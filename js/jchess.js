// jchess.js - JChess: a chess engine where every piece is every type of piece with a status,
// every move that does not apply is a ghost, and the search tree is addressed in base 9.
// JavaScript (ES5). A plain script: no module system, nothing exported, nothing required.
// © 2026 Cyborg Unicorn Pty Ltd

// the statuses a piece can hold. A piece never changes its slot: capture, promotion, castling
// rights and the en passant window are all a write to its status.
var g_objJChessStatus =
{
	dead: 0,
	pawn: 1,
	pawnJumped: 2,		// a pawn that has just made its double step (can be taken en passant)
	knight: 3,
	bishop: 4,
	rookUnmoved: 5,		// a rook that can still castle
	rook: 6,
	queen: 7,
	kingUnmoved: 8,		// a king that can still castle
	king: 9
};

// a move is 4 base-9 digits: piece (2 digits, 0..80), direction (0..8), extent (0..8).
//   piece      0..15 are the side's pieces; 16..80 are ghost slots
//   direction  0 N, 1 NE, 2 E, 3 SE, 4 S, 5 SW, 6 W, 7 NW (as the side to move sees the board); 8 is stay: a ghost
//   extent     0 the knight jump that belongs to the direction; 1..7 the distance along the ray
//              pawn: 1 one step (a queen on the last rank), 2 the double step, 3 / 4 / 5 one step
//              promoting to rook / bishop / knight
//              king: 2 east or west is castling
// code = ((piece * 9) + direction) * 9 + extent, 0..6560. An address is one code per ply.

function JChess()
{
	var m_intInfinity = 1000000;
	var m_intMate = 100000;
	var m_intUndoStride = 10;
	var m_intMaxDepth = 128;

	var m_arrDX = new Int8Array([0, 1, 1, 1, 0, -1, -1, -1]);
	var m_arrDY = new Int8Array([1, 1, 0, -1, -1, -1, 0, 1]);
	var m_arrJX = new Int8Array([1, 2, 2, 1, -1, -2, -2, -1]);
	var m_arrJY = new Int8Array([2, 1, -1, -2, -2, -1, 1, 2]);

	// per status, per direction: 0 off (ghost), 1 move only, 2 capture only, 3 both
	var m_arrSlide = new Int8Array([
		0, 0, 0, 0, 0, 0, 0, 0,		// dead
		1, 2, 0, 0, 0, 0, 0, 2,		// pawn
		1, 2, 0, 0, 0, 0, 0, 2,		// pawn jumped
		0, 0, 0, 0, 0, 0, 0, 0,		// knight
		0, 3, 0, 3, 0, 3, 0, 3,		// bishop
		3, 0, 3, 0, 3, 0, 3, 0,		// rook unmoved
		3, 0, 3, 0, 3, 0, 3, 0,		// rook
		3, 3, 3, 3, 3, 3, 3, 3,		// queen
		3, 3, 3, 3, 3, 3, 3, 3,		// king unmoved
		3, 3, 3, 3, 3, 3, 3, 3		// king
	]);
	var m_arrJump = new Int8Array([0, 0, 0, 3, 0, 0, 0, 0, 0, 0]);
	var m_arrRange = new Int8Array([0, 1, 1, 0, 7, 7, 7, 7, 1, 1]);
	var m_arrValue = new Int16Array([0, 100, 100, 320, 330, 500, 500, 900, 0, 0]);
	var m_arrCentre = new Int8Array([0, 1, 1, 3, 2, 0, 0, 1, 0, 0]);

	// the capture nonoid: 3 x 3 x 3 verdicts, index (a + 1) * 9 + (b + 1) * 3 + (c + 1)
	//   a  what is taken against what takes it: -1 worth less, 0 the same, +1 worth more
	//   b  the square moved to: -1 not attacked, 0 attacked but supported as often, +1 attacked more often than supported
	//   c  the move: -1 quiet, 0 capture, +1 promotion
	// verdict: +1 wins material, 0 even, -1 loses material
	var m_arrVerdict = new Int8Array([
		0, 1, 1,    0, -1, 0,    -1, -1, -1,
		0, 1, 1,    0, 0, 0,     -1, 0, -1,
		0, 1, 1,    0, 1, 0,     -1, 1, -1
	]);

	var m_arrStatus = new Int8Array(32);		// piece 0..15 white, 16..31 black
	var m_arrSquare = new Int8Array(32);		// file + rank * 8
	var m_arrBoard = new Int8Array(64);		// the piece on a square, or -1
	var m_arrKing = new Int8Array(2);
	var m_arrCentreSquare = new Int8Array(64);
	var m_arrUndo = new Int16Array(m_intMaxDepth * m_intUndoStride);
	var m_arrBuffers = [];
	var m_intUndo = 0;
	var m_intSide = 0;
	var m_intJumped = -1;
	var m_intNodes = 0;
	var m_intGhosts = 0;
	var m_intBaseDepth = 0;
	var m_intVerdictValue = 0;
	var m_intScoreNodes = 0;
	var m_intVerdictCell = 0;
	var m_arrHits = new Int32Array(27);		// how often each cell of the capture nonoid was read
	var m_blnCut = false;
	var m_strStart = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

	// how many pieces of a side attack a square (blnAny_a: stop at the first)
	function attackers(intSquare_a, intBySide_a, blnAny_a)
	{
		var intCount = 0;
		var intFile = intSquare_a & 7;
		var intRank = intSquare_a >> 3;
		var intDir = 0;
		var intF;
		var intR;
		var intDist;
		var intOccupant;
		var intStatus;
		var intBack;
		var blnGo;

		while (intDir < 8 && !(blnAny_a && intCount > 0))
		{
			intF = intFile;
			intR = intRank;
			intDist = 1;
			blnGo = true;
			while (blnGo)
			{
				intF += m_arrDX[intDir];
				intR += m_arrDY[intDir];
				if (intF < 0 || intF > 7 || intR < 0 || intR > 7)
				{
					blnGo = false;
				}
				else
				{
					intOccupant = m_arrBoard[intF + intR * 8];
					if (intOccupant >= 0)
					{
						if ((intOccupant >> 4) === intBySide_a)
						{
							intStatus = m_arrStatus[intOccupant];
							// the direction from that piece back to the square, as its own side sees the board
							intBack = (intBySide_a === 0) ? ((intDir + 4) & 7) : ((8 - intDir) & 7);
							if ((m_arrSlide[intStatus * 8 + intBack] & 2) !== 0 && intDist <= m_arrRange[intStatus])
							{
								intCount++;
							}
						}
						blnGo = false;
					}
				}
				intDist++;
			}

			intF = intFile + m_arrJX[intDir];
			intR = intRank + m_arrJY[intDir];
			if (intF >= 0 && intF < 8 && intR >= 0 && intR < 8)
			{
				intOccupant = m_arrBoard[intF + intR * 8];
				if (intOccupant >= 0 && (intOccupant >> 4) === intBySide_a && m_arrJump[m_arrStatus[intOccupant]] !== 0)
				{
					intCount++;
				}
			}
			intDir++;
		}

		return intCount;
	}

	function buffer(intDepth_a)
	{
		while (m_arrBuffers.length <= intDepth_a)
		{
			m_arrBuffers.push(new Int16Array(256));
		}

		return m_arrBuffers[intDepth_a];
	}

	function buildCentre()
	{
		var intSquare;
		var intF;
		var intR;

		for (intSquare = 0; intSquare < 64; intSquare++)
		{
			intF = 2 * (intSquare & 7) - 7;
			intR = 2 * (intSquare >> 3) - 7;
			m_arrCentreSquare[intSquare] = 6 - (((intF < 0 ? -intF : intF) + (intR < 0 ? -intR : intR)) >> 1);
		}
	}

	// the rook a king can castle with along a direction, or -1: the ray is empty up to an own unmoved rook
	function castleRook(intKing_a, intDir_a)
	{
		var intResult = -1;
		var intSquare = m_arrSquare[intKing_a];
		var intF = intSquare & 7;
		var intR = intSquare >> 3;
		var intOccupant;
		var blnGo = true;

		while (blnGo)
		{
			intF += m_arrDX[intDir_a];
			if (intF < 0 || intF > 7)
			{
				blnGo = false;
			}
			else
			{
				intOccupant = m_arrBoard[intF + intR * 8];
				if (intOccupant >= 0)
				{
					if ((intOccupant >> 4) === (intKing_a >> 4) && m_arrStatus[intOccupant] === 5)
					{
						intResult = intOccupant;
					}
					blnGo = false;
				}
			}
		}

		return intResult;
	}

	// pass 1 of growing a level: how many children the level would have. Nothing is stored but the counts.
	function countChildren(objLevel_a, intLevel_a)
	{
		var intTotal = 0;
		var intNode;
		var intCount;
		var arrMoves;

		for (intNode = 0; intNode < objLevel_a.intCount; intNode++)
		{
			intCount = 0;
			if (objLevel_a.arrFlag[intNode] === 0)
			{
				replay(objLevel_a.arrAddress, intNode * intLevel_a, intLevel_a);
				arrMoves = buffer(m_intUndo / m_intUndoStride);
				intCount = legal(arrMoves);
				unreplay(intLevel_a);
			}
			objLevel_a.arrCount[intNode] = intCount;
			intTotal += intCount;
		}

		return intTotal;
	}

	// material and a little for the centre, as the side to move sees it
	function evaluate()
	{
		var intScore = 0;
		var intPiece;
		var intStatus;
		var intValue;

		for (intPiece = 0; intPiece < 32; intPiece++)
		{
			intStatus = m_arrStatus[intPiece];
			if (intStatus !== 0)
			{
				intValue = m_arrValue[intStatus] + m_arrCentre[intStatus] * m_arrCentreSquare[m_arrSquare[intPiece]];
				if ((intPiece >> 4) === m_intSide)
				{
					intScore += intValue;
				}
				else
				{
					intScore -= intValue;
				}
			}
		}

		return intScore;
	}

	// pass 2 of growing a level: the children, their addresses, and the nodes that end here
	function fillChildren(objLevel_a, intLevel_a, intTotal_a, intPlies_a)
	{
		var objChild = newLevel(intTotal_a, intLevel_a + 1);
		var intNext = 0;
		var intNode;
		var intCount;
		var intMove;
		var intDigit;
		var arrMoves;

		for (intNode = 0; intNode < objLevel_a.intCount; intNode++)
		{
			objLevel_a.arrFirst[intNode] = intNext;
			if (objLevel_a.arrFlag[intNode] === 0)
			{
				replay(objLevel_a.arrAddress, intNode * intLevel_a, intLevel_a);
				arrMoves = buffer(m_intUndo / m_intUndoStride);
				intCount = legal(arrMoves);
				if (intCount === 0)
				{
					// no move: mate or stalemate. The node ends here.
					objLevel_a.arrFlag[intNode] = 1;
					objLevel_a.arrScore[intNode] = inCheck(m_intSide) ? (intLevel_a - m_intMate) : 0;
				}
				for (intMove = 0; intMove < intCount; intMove++)
				{
					for (intDigit = 0; intDigit < intLevel_a; intDigit++)
					{
						objChild.arrAddress[intNext * (intLevel_a + 1) + intDigit] = objLevel_a.arrAddress[intNode * intLevel_a + intDigit];
					}
					objChild.arrAddress[intNext * (intLevel_a + 1) + intLevel_a] = arrMoves[intMove];
					if (m_blnCut && (intPlies_a - intLevel_a) > 1)
					{
						makeMove(arrMoves[intMove]);
						if (verdictOf() < 0)
						{
							// not worth further analysis: the node keeps a static score, less what stands to be lost
							objChild.arrFlag[intNext] = 2;
							objChild.arrScore[intNext] = evaluate() + m_intVerdictValue;
						}
						unmakeMove();
					}
					m_intNodes++;
					intNext++;
				}
				unreplay(intLevel_a);
			}
		}

		return objChild;
	}

	// every move slot of the side to move that is not a ghost by the tables and the board (the king's
	// safety is not looked at here). Returns the count; the codes go in arrOut_a.
	function generate(arrOut_a)
	{
		var intCount = 0;
		var intSign = (m_intSide === 0) ? 1 : -1;
		var intPiece;
		var intG;
		var intStatus;
		var intFrom;
		var intFile;
		var intRank;
		var intCode;
		var intDir;
		var intMode;
		var intRange;
		var intDist;
		var intF;
		var intR;
		var intOccupant;
		var intOther;
		var intLast = (m_intSide === 0) ? 7 : 0;
		var intHome = (m_intSide === 0) ? 1 : 6;
		var blnPawn;
		var blnGo;
		var blnAdd;

		for (intPiece = 0; intPiece < 16; intPiece++)
		{
			intG = m_intSide * 16 + intPiece;
			intStatus = m_arrStatus[intG];
			if (intStatus !== 0)
			{
				intFrom = m_arrSquare[intG];
				intFile = intFrom & 7;
				intRank = intFrom >> 3;
				blnPawn = (intStatus <= 2);
				for (intDir = 0; intDir < 8; intDir++)
				{
					intCode = (intPiece * 9 + intDir) * 9;

					if (m_arrJump[intStatus] !== 0)
					{
						intF = intFile + m_arrJX[intDir];
						intR = intRank + m_arrJY[intDir] * intSign;
						if (intF >= 0 && intF < 8 && intR >= 0 && intR < 8)
						{
							intOccupant = m_arrBoard[intF + intR * 8];
							if (intOccupant < 0 || (intOccupant >> 4) !== m_intSide)
							{
								arrOut_a[intCount] = intCode;
								intCount++;
							}
						}
					}

					intMode = m_arrSlide[intStatus * 8 + intDir];
					if (intMode !== 0)
					{
						intRange = m_arrRange[intStatus];
						if (blnPawn && intMode === 1 && intRank === intHome)
						{
							intRange = 2;
						}
						intF = intFile;
						intR = intRank;
						intDist = 1;
						blnGo = true;
						while (blnGo && intDist <= intRange)
						{
							intF += m_arrDX[intDir];
							intR += m_arrDY[intDir] * intSign;
							if (intF < 0 || intF > 7 || intR < 0 || intR > 7)
							{
								blnGo = false;
							}
							else
							{
								blnAdd = false;
								intOccupant = m_arrBoard[intF + intR * 8];
								if (intOccupant < 0)
								{
									if ((intMode & 1) !== 0)
									{
										blnAdd = true;
									}
									else if (blnPawn)
									{
										// capture only, onto an empty square: en passant, if the pawn beside has just jumped
										intOther = m_arrBoard[intF + intRank * 8];
										if (intOther >= 0 && (intOther >> 4) !== m_intSide && m_arrStatus[intOther] === 2)
										{
											blnAdd = true;
										}
									}
								}
								else
								{
									if ((intOccupant >> 4) !== m_intSide && (intMode & 2) !== 0)
									{
										blnAdd = true;
									}
									blnGo = false;
								}
								if (blnAdd)
								{
									if (blnPawn && intR === intLast)
									{
										arrOut_a[intCount] = intCode + 1;
										arrOut_a[intCount + 1] = intCode + 3;
										arrOut_a[intCount + 2] = intCode + 4;
										arrOut_a[intCount + 3] = intCode + 5;
										intCount += 4;
									}
									else
									{
										arrOut_a[intCount] = intCode + intDist;
										intCount++;
									}
								}
							}
							intDist++;
						}

						if (intStatus === 8 && (intDir === 2 || intDir === 6))
						{
							if (castleRook(intG, intDir) >= 0)
							{
								if (attackers(intFrom, m_intSide ^ 1, true) === 0 && attackers(intFrom + m_arrDX[intDir], m_intSide ^ 1, true) === 0)
								{
									arrOut_a[intCount] = intCode + 2;
									intCount++;
								}
							}
						}
					}
				}
			}
		}

		return intCount;
	}

	function inCheck(intSide_a)
	{
		return attackers(m_arrSquare[m_arrKing[intSide_a]], intSide_a ^ 1, true) > 0;
	}

	// the legal moves of the side to move: the generated slots less the ones that leave the king attacked
	function legal(arrOut_a)
	{
		var intCount = generate(arrOut_a);
		var intKept = 0;
		var intMove;
		var intCode;

		for (intMove = 0; intMove < intCount; intMove++)
		{
			intCode = arrOut_a[intMove];
			makeMove(intCode);
			if (!inCheck(m_intSide ^ 1))
			{
				arrOut_a[intKept] = intCode;
				intKept++;
			}
			unmakeMove();
		}

		return intKept;
	}

	// a move is status writes: the mover, what it takes, the rook of a castle, the pawn whose en passant window closes
	function makeMove(intCode_a)
	{
		var intPiece = (intCode_a / 81) | 0;
		var intDir = ((intCode_a / 9) | 0) % 9;
		var intExtent = intCode_a % 9;
		var intSign = (m_intSide === 0) ? 1 : -1;
		var intG = m_intSide * 16 + intPiece;
		var intStatus = m_arrStatus[intG];
		var intFrom = m_arrSquare[intG];
		var intTo;
		var intDist;
		var intVictim;
		var intVictimSquare;
		var intVictimStatus = 0;
		var intNewStatus = intStatus;
		var intRook = -1;
		var intRookFrom = 0;
		var intRookStatus = 0;
		var intPointer = m_intUndo;

		if (intExtent === 0)
		{
			intTo = intFrom + m_arrJX[intDir] + m_arrJY[intDir] * intSign * 8;
		}
		else
		{
			intDist = (intStatus <= 2 && intExtent >= 3) ? 1 : intExtent;
			intTo = intFrom + intDist * (m_arrDX[intDir] + m_arrDY[intDir] * intSign * 8);
		}

		intVictim = m_arrBoard[intTo];
		intVictimSquare = intTo;
		if (intStatus <= 2)
		{
			if (intVictim < 0 && m_arrDX[intDir] !== 0)
			{
				// en passant: the pawn taken stands beside, not on the square moved to
				intVictimSquare = (intTo & 7) + (intFrom >> 3) * 8;
				intVictim = m_arrBoard[intVictimSquare];
			}
			if ((intTo >> 3) === ((m_intSide === 0) ? 7 : 0))
			{
				intNewStatus = (intExtent === 1) ? 7 : ((intExtent === 3) ? 6 : ((intExtent === 4) ? 4 : 3));
			}
			else
			{
				intNewStatus = (intExtent === 2) ? 2 : 1;
			}
		}
		else if (intStatus === 5)
		{
			intNewStatus = 6;
		}
		else if (intStatus === 8)
		{
			intNewStatus = 9;
			if (intExtent === 2)
			{
				intRook = castleRook(intG, intDir);
				intRookFrom = m_arrSquare[intRook];
				intRookStatus = m_arrStatus[intRook];
			}
		}

		// the en passant window of the other side's pawn closes
		if (m_intJumped >= 0)
		{
			m_arrStatus[m_intJumped] = 1;
		}
		if (intVictim >= 0)
		{
			intVictimStatus = m_arrStatus[intVictim];
			m_arrStatus[intVictim] = 0;
			m_arrBoard[intVictimSquare] = -1;
		}

		m_arrUndo[intPointer] = intG;
		m_arrUndo[intPointer + 1] = intFrom;
		m_arrUndo[intPointer + 2] = intStatus;
		m_arrUndo[intPointer + 3] = intVictim;
		m_arrUndo[intPointer + 4] = intVictimSquare;
		m_arrUndo[intPointer + 5] = intVictimStatus;
		m_arrUndo[intPointer + 6] = m_intJumped;
		m_arrUndo[intPointer + 7] = intRook;
		m_arrUndo[intPointer + 8] = intRookFrom;
		m_arrUndo[intPointer + 9] = intRookStatus;
		m_intUndo = intPointer + m_intUndoStride;

		m_arrBoard[intFrom] = -1;
		m_arrBoard[intTo] = intG;
		m_arrSquare[intG] = intTo;
		m_arrStatus[intG] = intNewStatus;
		if (intRook >= 0)
		{
			m_arrBoard[intRookFrom] = -1;
			m_arrBoard[intFrom + m_arrDX[intDir]] = intRook;
			m_arrSquare[intRook] = intFrom + m_arrDX[intDir];
			m_arrStatus[intRook] = 6;
		}
		m_intJumped = (intNewStatus === 2) ? intG : -1;
		m_intSide ^= 1;
	}

	// the value of the position for the side to move, looking intPlies_a ahead. Every child is looked at:
	// a node never needs to know what its siblings found.
	function negamax(intPlies_a)
	{
		var intBest = -m_intInfinity;
		var intLegal = 0;
		var intDepth = m_intUndo / m_intUndoStride;
		var arrMoves;
		var intCount;
		var intMove;
		var intScore;

		if (intPlies_a <= 0)
		{
			intBest = evaluate();
		}
		else
		{
			arrMoves = buffer(intDepth);
			intCount = generate(arrMoves);
			for (intMove = 0; intMove < intCount; intMove++)
			{
				makeMove(arrMoves[intMove]);
				if (inCheck(m_intSide ^ 1))
				{
					m_intGhosts++;
				}
				else
				{
					intLegal++;
					m_intNodes++;
					if (intPlies_a <= 1)
					{
						intScore = -evaluate();
					}
					else if (m_blnCut && verdictOf() < 0)
					{
						intScore = -evaluate() - m_intVerdictValue;
					}
					else
					{
						intScore = -negamax(intPlies_a - 1);
					}
					if (intScore > intBest)
					{
						intBest = intScore;
					}
				}
				unmakeMove();
			}
			if (intLegal === 0)
			{
				intBest = inCheck(m_intSide) ? ((intDepth - m_intBaseDepth) - m_intMate) : 0;
			}
		}

		return intBest;
	}

	function newLevel(intCount_a, intLevel_a)
	{
		return {
			intCount: intCount_a,
			arrAddress: new Uint16Array(intCount_a * intLevel_a),
			arrFirst: new Int32Array(intCount_a),
			arrCount: new Int32Array(intCount_a),
			arrScore: new Int32Array(intCount_a),
			arrFlag: new Int8Array(intCount_a)		// 0 open, 1 no moves (mate or stalemate), 2 cut by the verdict
		};
	}

	// the held levels folded as far as they are known: a node not scored yet steps aside like a ghost
	function peekLevels(objSearch_a)
	{
		var arrPeek = [];
		var intLevel;
		var intNode;
		var intChild;
		var intBest;
		var intScore;
		var objLevel;
		var objPeek;
		var objBelow = null;

		for (intLevel = objSearch_a.intHeld; intLevel >= 0; intLevel--)
		{
			objLevel = objSearch_a.arrLevels[intLevel];
			objPeek = {
				arrScore: new Int32Array(objLevel.intCount),
				arrKnown: new Int8Array(objLevel.intCount),
				arrDone: new Int32Array(objLevel.intCount),
				arrTotal: new Int32Array(objLevel.intCount)
			};
			for (intNode = 0; intNode < objLevel.intCount; intNode++)
			{
				if (objLevel.arrFlag[intNode] !== 0)
				{
					objPeek.arrScore[intNode] = objLevel.arrScore[intNode];
					objPeek.arrKnown[intNode] = 1;
					objPeek.arrDone[intNode] = 1;
					objPeek.arrTotal[intNode] = 1;
				}
				else if (intLevel === objSearch_a.intHeld)
				{
					objPeek.arrTotal[intNode] = 1;
					if (objSearch_a.arrDone !== null && objSearch_a.arrDone[intNode] !== 0)
					{
						objPeek.arrScore[intNode] = objLevel.arrScore[intNode];
						objPeek.arrKnown[intNode] = 1;
						objPeek.arrDone[intNode] = 1;
					}
				}
				else
				{
					intBest = -m_intInfinity;
					for (intChild = objLevel.arrFirst[intNode]; intChild < objLevel.arrFirst[intNode] + objLevel.arrCount[intNode]; intChild++)
					{
						objPeek.arrDone[intNode] += objBelow.arrDone[intChild];
						objPeek.arrTotal[intNode] += objBelow.arrTotal[intChild];
						if (objBelow.arrKnown[intChild] !== 0)
						{
							intScore = -objBelow.arrScore[intChild];
							if (intScore > intBest)
							{
								intBest = intScore;
							}
							objPeek.arrKnown[intNode] = 1;
						}
					}
					objPeek.arrScore[intNode] = intBest;
				}
			}
			arrPeek[intLevel] = objPeek;
			objBelow = objPeek;
		}

		return arrPeek;
	}

	// one level of a peek as the moves out of a node: codes, values for the side moving, how far each is done
	function peekMoves(objSearch_a, arrPeek_a, intLevel_a, intFirst_a, intCount_a)
	{
		var objLevel = objSearch_a.arrLevels[intLevel_a];
		var objPeek = arrPeek_a[intLevel_a];
		var objResult = { arrCodes: [], arrValues: [], arrKnown: [], arrDone: [], arrTotal: [], intBest: -1 };
		var intBest = -m_intInfinity;
		var intNode;

		for (intNode = intFirst_a; intNode < intFirst_a + intCount_a; intNode++)
		{
			objResult.arrCodes.push(objLevel.arrAddress[intNode * intLevel_a + intLevel_a - 1]);
			objResult.arrValues.push(-objPeek.arrScore[intNode]);
			objResult.arrKnown.push(objPeek.arrKnown[intNode]);
			objResult.arrDone.push(objPeek.arrDone[intNode]);
			objResult.arrTotal.push(objPeek.arrTotal[intNode]);
			if (objPeek.arrKnown[intNode] !== 0 && -objPeek.arrScore[intNode] > intBest)
			{
				intBest = -objPeek.arrScore[intNode];
				objResult.intBest = intNode - intFirst_a;
			}
		}

		return objResult;
	}

	function perftRun(intPlies_a)
	{
		var intTotal = 0;
		var arrMoves = buffer(m_intUndo / m_intUndoStride);
		var intCount = generate(arrMoves);
		var intMove;

		for (intMove = 0; intMove < intCount; intMove++)
		{
			makeMove(arrMoves[intMove]);
			if (!inCheck(m_intSide ^ 1))
			{
				intTotal += (intPlies_a <= 1) ? 1 : perftRun(intPlies_a - 1);
			}
			unmakeMove();
		}

		return intTotal;
	}

	function replay(arrAddress_a, intOffset_a, intCount_a)
	{
		var intDigit;

		for (intDigit = 0; intDigit < intCount_a; intDigit++)
		{
			makeMove(arrAddress_a[intOffset_a + intDigit]);
		}
	}

	// one unit of a search held open: grow one level (sized before it is made), or score one node of
	// the last held level from its address, or flow the values up to the root
	function searchUnit(objSearch_a)
	{
		var objLevel;
		var objChild;
		var intTotal;
		var numNext;
		var intNode;
		var intLevel;
		var intChild;
		var intBest;
		var intBestChild = -1;
		var intScore;
		var intMove = -1;
		var intHeld = objSearch_a.intHeld;

		if (objSearch_a.intPhase === 0)
		{
			if (intHeld >= objSearch_a.intPlies)
			{
				objSearch_a.intPhase = 1;
			}
			else
			{
				objLevel = objSearch_a.arrLevels[intHeld];
				intTotal = countChildren(objLevel, intHeld);
				numNext = intTotal * (2 * (intHeld + 1) + 13);
				if (intHeld >= 1 && objSearch_a.numBytes + numNext > objSearch_a.numBudget)
				{
					objSearch_a.intStoppedAt = intHeld + 1;
					objSearch_a.numRefused = numNext;
					objSearch_a.intPhase = 1;
				}
				else
				{
					objSearch_a.arrLevels.push(fillChildren(objLevel, intHeld, intTotal, objSearch_a.intPlies));
					objSearch_a.arrCounts.push(intTotal);
					objSearch_a.numBytes += numNext;
					objSearch_a.intHeld = intHeld + 1;
					if (objSearch_a.intHeld >= objSearch_a.intPlies)
					{
						objSearch_a.intPhase = 1;
					}
				}
			}
			if (objSearch_a.intPhase === 1)
			{
				objLevel = objSearch_a.arrLevels[objSearch_a.intHeld];
				objSearch_a.arrDone = new Int8Array(objLevel.intCount);
				objSearch_a.arrOrder = objSearch_a.blnShuffle ? shuffled(objLevel.intCount) : null;
				objSearch_a.intNext = 0;
			}
		}
		else if (objSearch_a.intPhase === 1)
		{
			objLevel = objSearch_a.arrLevels[intHeld];
			if (objSearch_a.intNext >= objLevel.intCount)
			{
				objSearch_a.intPhase = 2;
			}
			else
			{
				intNode = (objSearch_a.arrOrder !== null) ? objSearch_a.arrOrder[objSearch_a.intNext] : objSearch_a.intNext;
				if (objLevel.arrFlag[intNode] === 0)
				{
					replay(objLevel.arrAddress, intNode * intHeld, intHeld);
					objLevel.arrScore[intNode] = negamax(objSearch_a.intPlies - intHeld);
					unreplay(intHeld);
				}
				objSearch_a.arrDone[intNode] = 1;
				objSearch_a.intLeaf = intNode;
				objSearch_a.intNext++;
			}
		}
		else if (objSearch_a.intPhase === 2)
		{
			// flow up: each parent takes the best of its children, seen from its own side
			for (intLevel = intHeld - 1; intLevel >= 0; intLevel--)
			{
				objLevel = objSearch_a.arrLevels[intLevel];
				objChild = objSearch_a.arrLevels[intLevel + 1];
				for (intNode = 0; intNode < objLevel.intCount; intNode++)
				{
					if (objLevel.arrFlag[intNode] === 0)
					{
						intBest = -m_intInfinity;
						for (intChild = objLevel.arrFirst[intNode]; intChild < objLevel.arrFirst[intNode] + objLevel.arrCount[intNode]; intChild++)
						{
							intScore = -objChild.arrScore[intChild];
							if (intScore > intBest)
							{
								intBest = intScore;
								if (intLevel === 0)
								{
									intBestChild = intChild;
								}
							}
						}
						objLevel.arrScore[intNode] = intBest;
					}
				}
			}
			if (intBestChild >= 0)
			{
				intMove = objSearch_a.arrLevels[1].arrAddress[intBestChild];
			}
			objSearch_a.intScore = objSearch_a.arrLevels[0].arrScore[0];
			objSearch_a.intMove = intMove;
			objSearch_a.strMove = (intMove >= 0) ? textOf(intMove) : '';
			objSearch_a.intPhase = 3;
		}
	}

	function setFen(strFen_a)
	{
		var arrParts = strFen_a.replace(/^\s+|\s+$/g, '').split(/\s+/);
		var arrRows = arrParts[0].split('/');
		var arrNext = [0, 0];
		var strLetters = 'pnbrqk';
		var arrLetterStatus = [1, 3, 4, 6, 7, 9];
		var intRow;
		var intChar;
		var intFile;
		var intRank;
		var intSide;
		var intType;
		var intPiece;
		var intBest;
		var intSquare;
		var strChar;
		var strCastle = (arrParts.length > 2) ? arrParts[2] : '-';
		var strPassant = (arrParts.length > 3) ? arrParts[3] : '-';

		if (arrRows.length !== 8)
		{
			throw new Error('JChess: a position has 8 ranks');
		}
		for (intPiece = 0; intPiece < 32; intPiece++)
		{
			m_arrStatus[intPiece] = 0;
			m_arrSquare[intPiece] = 0;
		}
		for (intSquare = 0; intSquare < 64; intSquare++)
		{
			m_arrBoard[intSquare] = -1;
		}
		m_arrKing[0] = -1;
		m_arrKing[1] = -1;

		for (intRow = 0; intRow < 8; intRow++)
		{
			intRank = 7 - intRow;
			intFile = 0;
			for (intChar = 0; intChar < arrRows[intRow].length; intChar++)
			{
				strChar = arrRows[intRow].charAt(intChar);
				if (strChar >= '1' && strChar <= '8')
				{
					intFile += parseInt(strChar, 10);
				}
				else
				{
					intType = strLetters.indexOf(strChar.toLowerCase());
					intSide = (strChar === strChar.toLowerCase()) ? 1 : 0;
					if (intType < 0 || intFile > 7 || arrNext[intSide] > 15)
					{
						throw new Error('JChess: cannot place ' + strChar);
					}
					intPiece = intSide * 16 + arrNext[intSide];
					arrNext[intSide]++;
					m_arrStatus[intPiece] = arrLetterStatus[intType];
					m_arrSquare[intPiece] = intFile + intRank * 8;
					m_arrBoard[intFile + intRank * 8] = intPiece;
					if (intType === 5)
					{
						m_arrKing[intSide] = intPiece;
					}
					intFile++;
				}
			}
		}
		if (m_arrKing[0] < 0 || m_arrKing[1] < 0)
		{
			throw new Error('JChess: each side needs a king');
		}

		// castling rights are statuses: the king unmoved, and the rook on that side unmoved
		for (intChar = 0; intChar < strCastle.length; intChar++)
		{
			strChar = strCastle.charAt(intChar);
			if (strChar !== '-')
			{
				intSide = (strChar === strChar.toLowerCase()) ? 1 : 0;
				intBest = -1;
				for (intPiece = intSide * 16; intPiece < intSide * 16 + 16; intPiece++)
				{
					if ((m_arrStatus[intPiece] === 6 || m_arrStatus[intPiece] === 5) && (m_arrSquare[intPiece] >> 3) === (m_arrSquare[m_arrKing[intSide]] >> 3))
					{
						if (strChar.toLowerCase() === 'k' && (m_arrSquare[intPiece] & 7) > (m_arrSquare[m_arrKing[intSide]] & 7))
						{
							if (intBest < 0 || m_arrSquare[intPiece] > m_arrSquare[intBest])
							{
								intBest = intPiece;
							}
						}
						if (strChar.toLowerCase() === 'q' && (m_arrSquare[intPiece] & 7) < (m_arrSquare[m_arrKing[intSide]] & 7))
						{
							if (intBest < 0 || m_arrSquare[intPiece] < m_arrSquare[intBest])
							{
								intBest = intPiece;
							}
						}
					}
				}
				if (intBest >= 0)
				{
					m_arrStatus[intBest] = 5;
					m_arrStatus[m_arrKing[intSide]] = 8;
				}
			}
		}

		m_intSide = (arrParts.length > 1 && arrParts[1] === 'b') ? 1 : 0;
		m_intJumped = -1;
		if (strPassant !== '-' && strPassant.length === 2)
		{
			// the square behind the pawn is given: the pawn itself gets the status
			intFile = strPassant.charCodeAt(0) - 97;
			intRank = strPassant.charCodeAt(1) - 49;
			intSquare = intFile + ((intRank === 2) ? 3 : 4) * 8;
			if (intFile >= 0 && intFile < 8 && m_arrBoard[intSquare] >= 0 && m_arrStatus[m_arrBoard[intSquare]] === 1)
			{
				m_intJumped = m_arrBoard[intSquare];
				m_arrStatus[m_intJumped] = 2;
			}
		}
		m_intUndo = 0;
	}

	function shuffled(intCount_a)
	{
		var arrOrder = new Int32Array(intCount_a);
		var intIndex;
		var intOther;
		var intSwap;

		for (intIndex = 0; intIndex < intCount_a; intIndex++)
		{
			arrOrder[intIndex] = intIndex;
		}
		for (intIndex = intCount_a - 1; intIndex > 0; intIndex--)
		{
			intOther = Math.floor(Math.random() * (intIndex + 1));
			intSwap = arrOrder[intIndex];
			arrOrder[intIndex] = arrOrder[intOther];
			arrOrder[intOther] = intSwap;
		}

		return arrOrder;
	}

	function squareText(intSquare_a)
	{
		return String.fromCharCode(97 + (intSquare_a & 7)) + String.fromCharCode(49 + (intSquare_a >> 3));
	}

	// a code as text in the position it is a move of: e2e4, e7e8q, e1g1
	function textOf(intCode_a)
	{
		var intPiece = (intCode_a / 81) | 0;
		var intDir = ((intCode_a / 9) | 0) % 9;
		var intExtent = intCode_a % 9;
		var intSign = (m_intSide === 0) ? 1 : -1;
		var intG = m_intSide * 16 + intPiece;
		var intStatus = m_arrStatus[intG];
		var intFrom = m_arrSquare[intG];
		var intTo;
		var intDist;
		var strResult;

		if (intExtent === 0)
		{
			intTo = intFrom + m_arrJX[intDir] + m_arrJY[intDir] * intSign * 8;
		}
		else
		{
			intDist = (intStatus <= 2 && intExtent >= 3) ? 1 : intExtent;
			intTo = intFrom + intDist * (m_arrDX[intDir] + m_arrDY[intDir] * intSign * 8);
		}
		strResult = squareText(intFrom) + squareText(intTo);
		if (intStatus <= 2 && (intTo >> 3) === ((m_intSide === 0) ? 7 : 0))
		{
			strResult += (intExtent === 1) ? 'q' : ((intExtent === 3) ? 'r' : ((intExtent === 4) ? 'b' : 'n'));
		}

		return strResult;
	}

	function unmakeMove()
	{
		var intPointer = m_intUndo - m_intUndoStride;
		var intG = m_arrUndo[intPointer];
		var intFrom = m_arrUndo[intPointer + 1];
		var intVictim = m_arrUndo[intPointer + 3];
		var intRook = m_arrUndo[intPointer + 7];

		m_intUndo = intPointer;
		m_intSide ^= 1;
		m_arrBoard[m_arrSquare[intG]] = -1;
		m_arrBoard[intFrom] = intG;
		m_arrSquare[intG] = intFrom;
		m_arrStatus[intG] = m_arrUndo[intPointer + 2];
		if (intRook >= 0)
		{
			m_arrBoard[m_arrSquare[intRook]] = -1;
			m_arrBoard[m_arrUndo[intPointer + 8]] = intRook;
			m_arrSquare[intRook] = m_arrUndo[intPointer + 8];
			m_arrStatus[intRook] = m_arrUndo[intPointer + 9];
		}
		if (intVictim >= 0)
		{
			m_arrStatus[intVictim] = m_arrUndo[intPointer + 5];
			m_arrBoard[m_arrUndo[intPointer + 4]] = intVictim;
		}
		m_intJumped = m_arrUndo[intPointer + 6];
		if (m_intJumped >= 0)
		{
			m_arrStatus[m_intJumped] = 2;
		}
	}

	function unreplay(intCount_a)
	{
		var intDigit;

		for (intDigit = 0; intDigit < intCount_a; intDigit++)
		{
			unmakeMove();
		}
	}

	// the capture nonoid read for the move just made: +1 wins material, 0 even, -1 loses material.
	// Leaves what now stands on the square moved to in m_intVerdictValue.
	function verdictOf()
	{
		var intPointer = m_intUndo - m_intUndoStride;
		var intG = m_arrUndo[intPointer];
		var intOldStatus = m_arrUndo[intPointer + 2];
		var intVictim = m_arrUndo[intPointer + 3];
		var intMover = m_arrValue[intOldStatus];
		var intGain = (intVictim >= 0) ? m_arrValue[m_arrUndo[intPointer + 5]] : 0;
		var intTarget = m_arrSquare[intG];
		var intAttack = attackers(intTarget, m_intSide, false);
		var intSupport;
		var intA = (intGain < intMover) ? -1 : ((intGain > intMover) ? 1 : 0);
		var intB = -1;
		var intC = -1;

		if (intAttack > 0)
		{
			intSupport = attackers(intTarget, m_intSide ^ 1, false);
			intB = (intAttack <= intSupport) ? 0 : 1;
		}
		if (intOldStatus <= 2 && m_arrStatus[intG] > 2)
		{
			intC = 1;
		}
		else if (intVictim >= 0)
		{
			intC = 0;
		}
		m_intVerdictValue = m_arrValue[m_arrStatus[intG]];
		m_intVerdictCell = (intA + 1) * 9 + (intB + 1) * 3 + (intC + 1);
		m_arrHits[m_intVerdictCell]++;

		return m_arrVerdict[m_intVerdictCell];
	}

	// the tables are this engine's own: change an entry to change the game (a new row is a new piece)
	this.slide = m_arrSlide;
	this.jump = m_arrJump;
	this.range = m_arrRange;
	this.values = m_arrValue;
	this.centre = m_arrCentre;
	this.verdict = m_arrVerdict;
	this.hits = m_arrHits;

	// the board at an address from here, as 64 characters, rank 8 first: a letter per piece, . for empty
	this.boardAt = function(arrAddress_a)
	{
		var strResult;

		replay(arrAddress_a, 0, arrAddress_a.length);
		strResult = this.toString().replace(/\n/g, '');
		unreplay(arrAddress_a.length);

		return strResult;
	};

	// is the side to move in check
	this.check = function()
	{
		return inCheck(m_intSide);
	};

	// fen() reads the position; fen(str) sets it
	this.fen = function(strFen_a)
	{
		var varResult = this;
		var strResult = '';
		var strLetters = '?ppnbrrqkk';
		var strCastle = '';
		var intRank;
		var intFile;
		var intEmpty;
		var intOccupant;
		var intSide;
		var intPiece;
		var strLetter;

		if (strFen_a !== undefined)
		{
			setFen(strFen_a);
		}
		else
		{
			for (intRank = 7; intRank >= 0; intRank--)
			{
				intEmpty = 0;
				for (intFile = 0; intFile < 8; intFile++)
				{
					intOccupant = m_arrBoard[intFile + intRank * 8];
					if (intOccupant < 0)
					{
						intEmpty++;
					}
					else
					{
						if (intEmpty > 0)
						{
							strResult += intEmpty;
							intEmpty = 0;
						}
						strLetter = strLetters.charAt(m_arrStatus[intOccupant]);
						strResult += (intOccupant < 16) ? strLetter.toUpperCase() : strLetter;
					}
				}
				if (intEmpty > 0)
				{
					strResult += intEmpty;
				}
				if (intRank > 0)
				{
					strResult += '/';
				}
			}
			for (intSide = 0; intSide < 2; intSide++)
			{
				if (m_arrStatus[m_arrKing[intSide]] === 8)
				{
					strLetter = '';
					for (intPiece = intSide * 16; intPiece < intSide * 16 + 16; intPiece++)
					{
						if (m_arrStatus[intPiece] === 5)
						{
							if ((m_arrSquare[intPiece] & 7) > (m_arrSquare[m_arrKing[intSide]] & 7))
							{
								strLetter = 'k' + strLetter;
							}
							else
							{
								strLetter = strLetter + 'q';
							}
						}
					}
					strCastle += (intSide === 0) ? strLetter.toUpperCase() : strLetter;
				}
			}
			strResult += (m_intSide === 0) ? ' w ' : ' b ';
			strResult += (strCastle === '') ? '-' : strCastle;
			if (m_intJumped >= 0)
			{
				strResult += ' ' + squareText(m_arrSquare[m_intJumped] + ((m_intJumped < 16) ? -8 : 8));
			}
			else
			{
				strResult += ' -';
			}
			strResult += ' 0 1';
			varResult = strResult;
		}

		return varResult;
	};

	// for a method written outside the engine: what a move here would take, in hundredths of a pawn
	// (the piece taken, plus what a promotion adds); 0 for a quiet move. The move is not made.
	this.gain = function(intCode_a)
	{
		var intPiece = (intCode_a / 81) | 0;
		var intDir = ((intCode_a / 9) | 0) % 9;
		var intExtent = intCode_a % 9;
		var intSign = (m_intSide === 0) ? 1 : -1;
		var intG = m_intSide * 16 + intPiece;
		var intStatus = m_arrStatus[intG];
		var intFrom = m_arrSquare[intG];
		var intTo;
		var intDist;
		var intVictim;
		var intResult = 0;

		if (intExtent === 0)
		{
			intTo = intFrom + m_arrJX[intDir] + m_arrJY[intDir] * intSign * 8;
		}
		else
		{
			intDist = (intStatus <= 2 && intExtent >= 3) ? 1 : intExtent;
			intTo = intFrom + intDist * (m_arrDX[intDir] + m_arrDY[intDir] * intSign * 8);
		}
		intVictim = m_arrBoard[intTo];
		if (intVictim >= 0)
		{
			intResult = m_arrValue[m_arrStatus[intVictim]];
		}
		else if (intStatus <= 2 && m_arrDX[intDir] !== 0)
		{
			intResult = m_arrValue[1];
		}
		if (intStatus <= 2 && (intTo >> 3) === ((m_intSide === 0) ? 7 : 0))
		{
			intResult += m_arrValue[(intExtent === 1) ? 7 : ((intExtent === 3) ? 6 : ((intExtent === 4) ? 4 : 3))] - m_arrValue[1];
		}

		return intResult;
	};

	// plan() stopped at a size: intStoppedAt is the first level whose estimate would pass the megabytes, or -1
	this.guard = function(intPlies_a, numMegabytes_a)
	{
		var objPlan = this.plan(intPlies_a);
		var numLive = 0;
		var intLevel = 0;

		objPlan.intStoppedAt = -1;
		while (intLevel < objPlan.arrLevels.length && objPlan.intStoppedAt < 0)
		{
			numLive += objPlan.arrLevels[intLevel].numBytes;
			if (numLive > numMegabytes_a * 1048576)
			{
				objPlan.intStoppedAt = intLevel;
			}
			intLevel++;
		}

		return objPlan;
	};

	// the capture nonoid read for a legal move here: { intVerdict, intCell }, the cell 0..26 as
	// (a + 1) * 9 + (b + 1) * 3 + (c + 1)
	this.judge = function(intCode_a)
	{
		var objResult = { intVerdict: 0, intCell: 0 };

		makeMove(intCode_a);
		objResult.intVerdict = verdictOf();
		objResult.intCell = m_intVerdictCell;
		m_arrHits[m_intVerdictCell]--;
		unmakeMove();

		return objResult;
	};

	// the moves of an address from here as text, one per ply
	this.lineText = function(arrAddress_a)
	{
		var arrResult = [];
		var intDigit;

		for (intDigit = 0; intDigit < arrAddress_a.length; intDigit++)
		{
			arrResult.push(textOf(arrAddress_a[intDigit]));
			makeMove(arrAddress_a[intDigit]);
		}
		unreplay(arrAddress_a.length);

		return arrResult;
	};

	// make a move by code or by text (e2e4); throws if it is not a legal move here. The last 32 moves
	// at least can be taken back with unmake().
	this.make = function(varMove_a)
	{
		var intCode = (typeof varMove_a === 'string') ? this.moveCode(varMove_a) : varMove_a;
		var arrMoves = this.moves();
		var blnFound = false;
		var intMove;
		var intKeep;

		for (intMove = 0; intMove < arrMoves.length; intMove++)
		{
			if (arrMoves[intMove] === intCode)
			{
				blnFound = true;
			}
		}
		if (!blnFound)
		{
			throw new Error('JChess: not a legal move: ' + varMove_a);
		}
		if (m_intUndo / m_intUndoStride >= m_intMaxDepth - 64)
		{
			// keep room for a search: the oldest half of the moves can no longer be taken back
			intKeep = m_intUndo - 32 * m_intUndoStride;
			for (intMove = 0; intMove < intKeep; intMove++)
			{
				m_arrUndo[intMove] = m_arrUndo[intMove + 32 * m_intUndoStride];
			}
			m_intUndo = intKeep;
		}
		makeMove(intCode);

		return this;
	};

	// the code of a move given as text, or -1
	this.moveCode = function(strMove_a)
	{
		var arrMoves = this.moves();
		var intResult = -1;
		var intMove;

		for (intMove = 0; intMove < arrMoves.length; intMove++)
		{
			if (textOf(arrMoves[intMove]) === strMove_a)
			{
				intResult = arrMoves[intMove];
			}
		}

		return intResult;
	};

	this.moveText = function(intCode_a)
	{
		return textOf(intCode_a);
	};

	// the legal moves here, as codes
	this.moves = function()
	{
		var arrMoves = buffer(m_intUndo / m_intUndoStride);
		var intCount = legal(arrMoves);
		var arrResult = [];
		var intMove;

		for (intMove = 0; intMove < intCount; intMove++)
		{
			arrResult.push(arrMoves[intMove]);
		}

		return arrResult;
	};

	// the legal moves at an address from here, as codes
	this.movesAt = function(arrAddress_a)
	{
		var arrResult;

		replay(arrAddress_a, 0, arrAddress_a.length);
		arrResult = this.moves();
		unreplay(arrAddress_a.length);

		return arrResult;
	};

	// the nodes looked at by scoreAt() since the count was last taken; taking it sets it back to 0
	this.nodes = function()
	{
		var intResult = m_intScoreNodes;

		m_intScoreNodes = 0;

		return intResult;
	};

	// the number of positions exactly intPlies_a moves from here: the check on the rules
	this.perft = function(intPlies_a)
	{
		return (intPlies_a <= 0) ? 1 : perftRun(intPlies_a);
	};

	// one piece: { intStatus, intSquare } for piece 0..31 (0..15 white)
	this.piece = function(intPiece_a)
	{
		return { intStatus: m_arrStatus[intPiece_a], intSquare: m_arrSquare[intPiece_a] };
	};

	// the size of a search before it is run: per level the address slots (6561 to the level), the most
	// chess allows (218 a ply), and an estimate from the moves available here. Nothing is searched.
	this.plan = function(intPlies_a)
	{
		var intMoves = this.moves().length;
		var arrLevels = [];
		var intLevel;
		var numEstimate;

		for (intLevel = 0; intLevel <= intPlies_a; intLevel++)
		{
			numEstimate = Math.pow(intMoves, intLevel);
			arrLevels.push({
				intLevel: intLevel,
				numSlots: Math.pow(6561, intLevel),
				numWorst: Math.pow(218, intLevel),
				numEstimate: numEstimate,
				intBytesPerNode: 2 * intLevel + 13,
				numBytes: numEstimate * (2 * intLevel + 13)
			});
		}

		return { intMoves: intMoves, arrLevels: arrLevels };
	};

	// for a method written outside the engine: take back the last push()
	this.pop = function()
	{
		unmakeMove();

		return this;
	};

	// for a method written outside the engine: every move slot of the side to move that is not a ghost by
	// the tables and the board, into arrOut_a (an Int16Array of 256); returns the count. The king's safety is
	// not looked at: push() the move and ask safe().
	this.pseudo = function(arrOut_a)
	{
		return generate(arrOut_a);
	};

	// for a method written outside the engine: make a move from pseudo() without checking it
	this.push = function(intCode_a)
	{
		makeMove(intCode_a);

		return this;
	};

	this.reset = function()
	{
		setFen(m_strStart);

		return this;
	};

	// for a method written outside the engine: after a push(), is the side that moved not left in check
	this.safe = function()
	{
		return !inCheck(m_intSide ^ 1);
	};

	// the value of the node at an address for the side to move there, looking intPlies_a further.
	// It depends on the address and this position only: any node can be scored in any order.
	this.scoreAt = function(arrAddress_a, intPlies_a)
	{
		var intResult;

		m_intBaseDepth = m_intUndo / m_intUndoStride;
		m_blnCut = false;
		m_intNodes = 0;
		replay(arrAddress_a, 0, arrAddress_a.length);
		intResult = negamax(intPlies_a);
		unreplay(arrAddress_a.length);
		m_intScoreNodes += m_intNodes + 1;

		return intResult;
	};

	// search intPlies ahead. The top of the tree is held level by level as addresses, as far as numMegabytes
	// allows (the first level is always held); each node of the last held level is then a subtree of its own,
	// scored from its address and folded to one value; the values flow up to the parents, each taking its best.
	//   { intPlies: 3, numMegabytes: 64, blnCut: false, blnShuffle: false }
	this.search = function(objOptions_a)
	{
		var objSearch = this.searchStart(objOptions_a);

		this.searchStep(objSearch);

		return objSearch;
	};

	// the address of the node of the last held level scored most recently, as an array of codes, or null
	this.searchAddress = function(objSearch_a)
	{
		var arrResult = null;
		var objLevel;
		var intDigit;

		if (objSearch_a.intLeaf >= 0)
		{
			arrResult = [];
			objLevel = objSearch_a.arrLevels[objSearch_a.intHeld];
			for (intDigit = 0; intDigit < objSearch_a.intHeld; intDigit++)
			{
				arrResult.push(objLevel.arrAddress[objSearch_a.intLeaf * objSearch_a.intHeld + intDigit]);
			}
		}

		return arrResult;
	};

	// a search as it stands, without disturbing it: the root's moves with their values so far, and (when
	// two levels are held) the replies to one of them (intChild_a, or -1 for the best so far).
	// { intDone, intTotal, objRoot, objReply }, each of the two { arrCodes, arrValues, arrKnown, arrDone, arrTotal, intBest }
	this.searchPeek = function(objSearch_a, intChild_a)
	{
		var arrPeek = peekLevels(objSearch_a);
		var objResult = { intDone: arrPeek[0].arrDone[0], intTotal: arrPeek[0].arrTotal[0], objRoot: null, objReply: null, intChild: -1 };
		var intChild = intChild_a;

		if (objSearch_a.intHeld >= 1)
		{
			objResult.objRoot = peekMoves(objSearch_a, arrPeek, 1, 0, objSearch_a.arrLevels[1].intCount);
			if (intChild === undefined || intChild < 0 || intChild >= objSearch_a.arrLevels[1].intCount)
			{
				intChild = objResult.objRoot.intBest;
			}
			if (objSearch_a.intHeld >= 2 && intChild >= 0)
			{
				objResult.intChild = intChild;
				objResult.objReply = peekMoves(objSearch_a, arrPeek, 2, objSearch_a.arrLevels[1].arrFirst[intChild], objSearch_a.arrLevels[1].arrCount[intChild]);
			}
		}

		return objResult;
	};

	// a search held open, for searchStep(). The position must not be changed until it is done.
	this.searchStart = function(objOptions_a)
	{
		var objOptions = objOptions_a || {};
		var intHit;

		for (intHit = 0; intHit < 27; intHit++)
		{
			m_arrHits[intHit] = 0;
		}

		return {
			intPlies: (objOptions.intPlies === undefined) ? 3 : objOptions.intPlies,
			numBudget: ((objOptions.numMegabytes === undefined) ? 64 : objOptions.numMegabytes) * 1048576,
			blnCut: (objOptions.blnCut === true),
			blnShuffle: (objOptions.blnShuffle === true),
			intBaseDepth: m_intUndo / m_intUndoStride,
			arrLevels: [newLevel(1, 0)],
			arrCounts: [1],
			arrDone: null,
			arrOrder: null,
			intPhase: 0,		// 0 growing the held levels, 1 scoring the last held level, 2 flowing up, 3 done
			intNext: 0,
			intLeaf: -1,
			intHeld: 0,
			intStoppedAt: -1,
			numBytes: 13,
			numRefused: 0,
			intNodes: 0,
			intGhosts: 0,
			intScore: 0,
			intMove: -1,
			strMove: ''
		};
	};

	// carry a search on for about numMilliseconds_a (to the end when left out); true when it is done
	this.searchStep = function(objSearch_a, numMilliseconds_a)
	{
		var numStart = new Date().getTime();
		var blnGo = (objSearch_a.intPhase !== 3);

		m_blnCut = objSearch_a.blnCut;
		m_intBaseDepth = objSearch_a.intBaseDepth;
		m_intNodes = 0;
		m_intGhosts = 0;
		while (blnGo)
		{
			searchUnit(objSearch_a);
			if (objSearch_a.intPhase === 3)
			{
				blnGo = false;
			}
			else if (numMilliseconds_a !== undefined && (new Date().getTime() - numStart) >= numMilliseconds_a)
			{
				blnGo = false;
			}
		}
		objSearch_a.intNodes += m_intNodes;
		objSearch_a.intGhosts += m_intGhosts;

		return objSearch_a.intPhase === 3;
	};

	// 0 white to move, 1 black
	this.side = function()
	{
		return m_intSide;
	};

	this.toString = function()
	{
		var strLetters = '?ppnbrrqkk';
		var strResult = '';
		var intRank;
		var intFile;
		var intOccupant;
		var strLetter;

		for (intRank = 7; intRank >= 0; intRank--)
		{
			for (intFile = 0; intFile < 8; intFile++)
			{
				intOccupant = m_arrBoard[intFile + intRank * 8];
				if (intOccupant < 0)
				{
					strResult += '.';
				}
				else
				{
					strLetter = strLetters.charAt(m_arrStatus[intOccupant]);
					strResult += (intOccupant < 16) ? strLetter.toUpperCase() : strLetter;
				}
			}
			strResult += '\n';
		}

		return strResult;
	};

	// take back the last move made with make()
	this.unmake = function()
	{
		if (m_intUndo <= 0)
		{
			throw new Error('JChess: no move to take back');
		}
		unmakeMove();

		return this;
	};

	// the static value of the position for the side to move: material and a little for the centre
	this.value = function()
	{
		return evaluate();
	};

	// constructor body: the centre table, then the start position
	buildCentre();
	setFen(m_strStart);
}
