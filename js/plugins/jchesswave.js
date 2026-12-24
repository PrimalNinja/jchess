// jchesswave.js - a method plugin: the nonoid wave, the parallel design pretended in one thread.
// The memory is taken once, when the method is made, and is full of unused nonoids from the start. One
// loop (the kernel) then runs tick after tick, and in each tick every nonoid in use does its one step at
// the same time: a new one spawns its children into unused nonoids or, when the memory has no room for
// another level, measures itself; a waiting one takes in what its children had by the end of the tick
// before and, once it can, settles. So the data goes down as a wave of spawns until the memory is full and
// comes back up as a wave of trits. Nothing is chosen for looking at: every legal move is spawned.
//
// A nonoid here is one 9-way sprawl: 27 cells in 3 planes of 9, one cell for each of its 9 children.
//   plane 0  the child's trit as this nonoid sees it (0 loses, 1 even, 2 wins; 3 not yet known)
//   plane 1  the child's state (0 no child, 1 waited for, 2 taken in)
//   plane 2  why a cell is empty or unused (0 in use, 1 no legal move behind it, 2 not needed: settled first)
// A move code is four 9-way digits (piece / 9, piece % 9, direction, extent), so one move is four sprawls
// deep: a position's nonoid, then the piece's two digits, then the direction, then the extent, whose
// children are the next positions. A nonoid's trit is the best of its cells; a position under an extent is
// seen from the other side, so its trit is turned over (2 - trit) on the way up. A nonoid settles as soon
// as one cell wins.
//
// In one thread each tick is a loop over the nonoids in use, but no nonoid reads anything another wrote in
// the same tick, so the order inside a tick does not matter and the ticks are a clock: what a parallel
// machine would take. On that machine every nonoid in the memory runs the same step every tick, in warps of
// 32 side by side, and most find nothing to do until the data reaches them. The method counts steps (the
// work), ticks (the clock), and for each tick how many warps had work in them against how many ran idle.
//
// Reposition: when a move is asked for and the position is one this memory already holds one or two moves
// below its root (the move played, or the move and its reply), the nonoids under it are carried to the
// front of the memory and become the new tree; the rest become unused again. Only what is new below them
// is spawned. A reply that was not spawned leaves nothing to carry and the wave starts from one nonoid.
// A move code names its piece by slot, so nothing is carried to a position that was set afresh from text.
// It uses only the engine's public members. Needs jchess.js and jchessmethods.js loaded first.
// © 2026 Cyborg Unicorn Pty Ltd

// objWeigher_a, optional: something with infinitesimal(base, code) for a move of the side to move. When
// given, equal trits at the root are parted by it in place of by the quick value of the move.
function JChessWave(objChess_a, objWeigher_a)
{
	var m_objChess = objChess_a;
	var m_objWeigher = objWeigher_a || null;
	var m_intBytesEach = 82;		// what one nonoid takes in the arrays below
	var m_intFree = 0;				// states
	var m_intNew = 1;
	var m_intWait = 2;
	var m_intDone = 3;
	var m_intQuietDepth = 8;
	var m_intInfinity = 1000000;
	var m_intMargin = 60;
	var m_arrNames = ['loses', 'even', 'wins'];
	var m_arrBuffers = [];
	var m_arrGains = [];
	var m_arrPath = [];
	var m_arrPredictions = [null, null];
	var m_objTally = { intChecked: 0, intCovered: 0, intExpected: 0, intHeld: 0, intBetter: 0, intWorse: 0 };
	var m_objCanvas = null;
	var m_objState = null;
	var m_intNodes = 0;
	var m_intPool = 0;				// how many nonoids the memory holds
	var m_intUsed = 0;
	var m_arrCells = null;			// 27 a nonoid
	var m_arrChild = null;			// 9 a nonoid: the index of each child, -1 for none
	var m_arrKind = null;			// 0 a position (and its first piece digit), 1 second piece digit, 2 direction, 3 extent
	var m_arrStatus = null;
	var m_arrNext = null;			// the state each nonoid will have when the tick ends
	var m_arrValue = null;
	var m_arrPly = null;
	var m_arrUp = null;				// for a position: the position it came from
	var m_arrMove = null;			// for a position: the move that made it
	var m_arrFlag = null;			// for a position: 0 spawned its moves, 1 measured where it stood, 2 no legal move
	var m_arrWarp = null;			// for each warp of 32 nonoids: the last tick it had work in
	var m_objHeld = null;			// what the memory holds from the last move: the key of each position 1 and 2 moves down
	var m_intWarp = 32;
	var m_intStamp = 0;

	// the memory, taken once: every nonoid unused
	function allocate(numMegabytes_a)
	{
		m_intPool = Math.max(64, Math.floor(numMegabytes_a * 1048576 / m_intBytesEach));
		m_arrCells = new Uint8Array(m_intPool * 27);
		m_arrChild = new Int32Array(m_intPool * 9);
		m_arrKind = new Uint8Array(m_intPool);
		m_arrStatus = new Uint8Array(m_intPool);
		m_arrNext = new Uint8Array(m_intPool);
		m_arrValue = new Uint8Array(m_intPool);
		m_arrPly = new Uint8Array(m_intPool);
		m_arrUp = new Int32Array(m_intPool);
		m_arrMove = new Int16Array(m_intPool);
		m_arrFlag = new Uint8Array(m_intPool);
		m_arrWarp = new Int32Array(Math.ceil(m_intPool / m_intWarp));
		m_objHeld = null;
	}

	// from a position's nonoid, the first best cell at each of the four sprawls: the best move there and the
	// position it leads to, as { intCode, intNode }, or null when the nonoid has no children
	function bestBelow(intNode_a)
	{
		var intNode = intNode_a;
		var intLevel;
		var intCell;
		var intBest;
		var intAt;
		var objResult = null;
		var blnGo = (m_arrStatus[intNode_a] === m_intDone);

		for (intLevel = 0; intLevel < 4 && blnGo; intLevel++)
		{
			intBest = -1;
			intAt = -1;
			for (intCell = 0; intCell < 9; intCell++)
			{
				if (m_arrCells[intNode * 27 + 9 + intCell] === 2 && m_arrCells[intNode * 27 + intCell] > intBest)
				{
					intBest = m_arrCells[intNode * 27 + intCell];
					intAt = intCell;
				}
			}
			if (intAt < 0)
			{
				blnGo = false;
			}
			else
			{
				intNode = m_arrChild[intNode * 9 + intAt];
			}
		}
		if (blnGo)
		{
			objResult = { intCode: m_arrMove[intNode], intNode: intNode };
		}

		return objResult;
	}

	function buffer(intPly_a)
	{
		while (m_arrBuffers.length <= intPly_a)
		{
			m_arrBuffers.push(new Int16Array(256));
			m_arrGains.push(new Int32Array(256));
		}

		return m_arrBuffers[intPly_a];
	}

	// reposition: the nonoids under one position are carried to the front of the memory, in the order a wave
	// would have spawned them, and that position becomes the root. Every position that was measured is new
	// again (it will spawn or be measured afresh); every nonoid above them waits again. Returns how many
	// were carried.
	function carry(intRoot_a)
	{
		var arrOld = [intRoot_a];
		var objNew = {};
		var arrCopy = [];
		var intDrop = m_arrPly[intRoot_a];
		var intAt = 0;
		var intOld;
		var intCell;
		var intChild;
		var objCopy;
		var intIndex;
		var blnLeaf;

		objNew[intRoot_a] = 0;
		while (intAt < arrOld.length)
		{
			intOld = arrOld[intAt];
			blnLeaf = (m_arrKind[intOld] === 0 && m_arrFlag[intOld] !== 0);
			objCopy = { intKind: m_arrKind[intOld], intPly: m_arrPly[intOld] - intDrop, intUp: m_arrUp[intOld], intMove: m_arrMove[intOld], intFlag: m_arrFlag[intOld], intValue: m_arrValue[intOld], arrChild: [-1, -1, -1, -1, -1, -1, -1, -1, -1] };
			for (intCell = 0; intCell < 9 && !blnLeaf; intCell++)
			{
				intChild = m_arrChild[intOld * 9 + intCell];
				if (intChild >= 0)
				{
					objNew[intChild] = arrOld.length;
					objCopy.arrChild[intCell] = arrOld.length;
					arrOld.push(intChild);
				}
			}
			arrCopy.push(objCopy);
			intAt++;
		}
		m_intUsed = 0;
		for (intIndex = 0; intIndex < arrCopy.length; intIndex++)
		{
			objCopy = arrCopy[intIndex];
			blnLeaf = (objCopy.intKind === 0 && objCopy.intFlag !== 0);
			spawn(objCopy.intKind, objCopy.intPly, (intIndex === 0) ? -1 : ((objCopy.intKind === 0) ? objNew[objCopy.intUp] : -1), objCopy.intMove, (objCopy.intKind === 0 && objCopy.intFlag === 2) ? m_intDone : (blnLeaf ? m_intNew : m_intWait));
			m_arrFlag[intIndex] = (objCopy.intFlag === 2) ? 2 : 0;
			if (objCopy.intKind === 0 && objCopy.intFlag === 2)
			{
				m_arrValue[intIndex] = objCopy.intValue;
			}
			for (intCell = 0; intCell < 9; intCell++)
			{
				if (objCopy.arrChild[intCell] >= 0)
				{
					m_arrChild[intIndex * 9 + intCell] = objCopy.arrChild[intCell];
					m_arrCells[intIndex * 27 + 9 + intCell] = 1;
					m_arrCells[intIndex * 27 + 18 + intCell] = 0;
				}
			}
			if (m_arrStatus[intIndex] !== m_intDone)
			{
				m_objState.arrActive.push(intIndex);
			}
			if (objCopy.intPly > m_objState.intDeepest)
			{
				m_objState.intDeepest = objCopy.intPly;
			}
		}

		return arrCopy.length;
	}

	// a prediction of this side's from two plies back: what did the other side really do, and where do I stand
	function checkPrediction(objPrediction_a, intBase_a)
	{
		var strKey = key();
		var intReply = -1;
		var intIndex;
		var intNow = trit(intBase_a, objPrediction_a.intBase);
		var strLine;

		for (intIndex = 0; intIndex < objPrediction_a.arrKeys.length; intIndex++)
		{
			if (objPrediction_a.arrKeys[intIndex] === strKey)
			{
				intReply = intIndex;
			}
		}
		m_objTally.intChecked++;
		strLine = '  check of ' + objPrediction_a.strMove + ' (said: ' + m_arrNames[objPrediction_a.intValue] + ' at worst';
		strLine += (objPrediction_a.intWitness >= 0) ? (', held there by ' + objPrediction_a.arrReplies[objPrediction_a.intWitness] + ')') : ')';
		if (intReply < 0)
		{
			strLine += ': the reply played was not one looked at';
		}
		else
		{
			m_objTally.intCovered++;
			strLine += ': the reply ' + objPrediction_a.arrReplies[intReply] + ' was one of the ' + objPrediction_a.arrKeys.length + ' spawned';
			if (intReply === objPrediction_a.intWitness)
			{
				m_objTally.intExpected++;
				strLine += ', and the one named';
			}
		}
		strLine += '; it now stands ' + m_arrNames[intNow] + ': ';
		if (intNow === objPrediction_a.intValue)
		{
			m_objTally.intHeld++;
			strLine += 'held';
		}
		else if (intNow > objPrediction_a.intValue)
		{
			m_objTally.intBetter++;
			strLine += 'better than said';
		}
		else
		{
			m_objTally.intWorse++;
			strLine += 'WORSE than said';
		}

		return strLine;
	}

	// the root has settled: each of my moves with its trit, the choice, its cause, the prediction kept
	function finish()
	{
		var objState = m_objState;
		var intLevelA;
		var intLevelB;
		var intLevelC;
		var intLevelD;
		var intA;
		var intB;
		var intC;
		var intD;
		var intPosition;
		var objMove;
		var objBest = null;
		var objReply;
		var objAnswer;
		var arrKeys = [];
		var arrReplies = [];
		var intIndex;
		var strLine;

		// every position one move below the root, through the four sprawls
		for (intLevelA = 0; intLevelA < 9; intLevelA++)
		{
			intA = m_arrChild[intLevelA];
			for (intLevelB = 0; intLevelB < 9 && intA >= 0; intLevelB++)
			{
				intB = m_arrChild[intA * 9 + intLevelB];
				for (intLevelC = 0; intLevelC < 9 && intB >= 0; intLevelC++)
				{
					intC = m_arrChild[intB * 9 + intLevelC];
					for (intLevelD = 0; intLevelD < 9 && intC >= 0; intLevelD++)
					{
						intD = m_arrChild[intC * 9 + intLevelD];
						if (intD >= 0)
						{
							objMove = { intCode: m_arrMove[intD], intNode: intD, strText: m_objChess.moveText(m_arrMove[intD]), intTrit: (m_arrStatus[intD] === m_intDone) ? (2 - m_arrValue[intD]) : -1, intQuick: 0, objWorth: null };
							if (m_objWeigher !== null)
							{
								objMove.objWorth = m_objWeigher.infinitesimal(objMove.intTrit, objMove.intCode);
							}
							m_objChess.push(objMove.intCode);
							objMove.intQuick = -quiet(-m_intInfinity, m_intInfinity, 1, m_intQuietDepth);
							m_objChess.pop();
							objState.arrMoves.push(objMove);
						}
					}
				}
			}
		}
		// equal trits are parted by the quick value of the move, as the other nonoid methods do by their order
		objState.arrMoves.sort(function(objA_a, objB_a)
		{
			return (m_objWeigher !== null) ? ((objB_a.objWorth.compare(objA_a.objWorth)) || (objA_a.intCode - objB_a.intCode)) : ((objB_a.intTrit - objA_a.intTrit) || (objB_a.intQuick - objA_a.intQuick) || (objA_a.intCode - objB_a.intCode));
		});
		objState.blnDone = true;
		if (objState.arrMoves.length > 0)
		{
			objBest = objState.arrMoves[0];
			objState.intMove = objBest.intCode;
			objState.intValue = Math.max(0, objBest.intTrit);
			strLine = '  ' + objBest.strText + ' = ' + m_arrNames[objState.intValue];
			objReply = bestBelow(objBest.intNode);
			m_objChess.push(objBest.intCode);
			if (objReply !== null)
			{
				strLine += ': held there by the reply ' + m_objChess.moveText(objReply.intCode);
				m_objChess.push(objReply.intCode);
				objAnswer = bestBelow(objReply.intNode);
				strLine += (objAnswer !== null) ? (', my best answer to it ' + m_objChess.moveText(objAnswer.intCode)) : '';
				m_objChess.pop();
			}
			// every reply spawned under the choice, for the check when I next move
			for (intIndex = 0; intIndex < m_intUsed; intIndex++)
			{
				if (m_arrKind[intIndex] === 0 && m_arrPly[intIndex] === 2 && m_arrUp[intIndex] === objBest.intNode)
				{
					arrReplies.push(m_objChess.moveText(m_arrMove[intIndex]));
					m_objChess.push(m_arrMove[intIndex]);
					arrKeys.push(key());
					m_objChess.pop();
					if (objReply !== null && intIndex === objReply.intNode)
					{
						objState.intWitness = arrKeys.length - 1;
					}
				}
			}
			m_objChess.pop();
			objState.arrLines.push(strLine);
			objState.arrLines.push('  ' + objState.intTicks + ' ticks, ' + objState.intSteps + ' steps: ' + (objState.intSteps / Math.max(1, objState.intTicks)).toFixed(0) + ' at once on average, ' + objState.intPeak + ' at most; ' + m_intUsed + ' of ' + m_intPool + ' nonoids used, ' + objState.intDeepest + ' moves deep, ' + objState.intMeasured + ' positions measured');
			objState.arrLines.push('  on the clock: ' + objState.intWarpsWorking + ' warp ticks with work in them, ' + (objState.intTicks * m_arrWarp.length - objState.intWarpsWorking) + ' idle (' + m_arrWarp.length + ' warps of ' + m_intWarp + ' nonoids, ' + objState.intTicks + ' ticks)' + ((objState.intCarried > 0) ? ('; carried over from the last move: ' + objState.intCarried + ' nonoids, newly brought into use: ' + (m_intUsed - objState.intCarried)) : '; nothing carried over'));
			m_arrPredictions[m_objChess.side()] = { intPly: objState.intPly, intBase: objState.intBase, intValue: objState.intValue, strMove: objBest.strText, intWitness: objState.intWitness, arrKeys: arrKeys, arrReplies: arrReplies };
		}
		// what the memory now holds one and two moves down, by position, for the next reposition
		m_objHeld = {};
		for (intIndex = 0; intIndex < m_intUsed; intIndex++)
		{
			if (m_arrKind[intIndex] === 0 && (m_arrPly[intIndex] === 1 || m_arrPly[intIndex] === 2))
			{
				intPosition = play(intIndex);
				m_objHeld[key() + slots()] = intIndex;
				while (intPosition > 0)
				{
					m_objChess.pop();
					intPosition--;
				}
			}
		}
	}

	// the position as it counts for telling two apart: the board, the side to move, castling, en passant
	function key()
	{
		return m_objChess.fen().split(' ').slice(0, 4).join(' ');
	}

	// the moves at this ply into its buffer, the ones that take most first; returns the count
	function ordered(intPly_a)
	{
		var arrMoves = buffer(intPly_a);
		var arrGains = m_arrGains[intPly_a];
		var intCount = m_objChess.pseudo(arrMoves);
		var intMove;
		var intOther;
		var intCode;
		var intGain;

		for (intMove = 0; intMove < intCount; intMove++)
		{
			arrGains[intMove] = m_objChess.gain(arrMoves[intMove]);
		}
		for (intMove = 1; intMove < intCount; intMove++)
		{
			intCode = arrMoves[intMove];
			intGain = arrGains[intMove];
			intOther = intMove - 1;
			while (intOther >= 0 && arrGains[intOther] < intGain)
			{
				arrMoves[intOther + 1] = arrMoves[intOther];
				arrGains[intOther + 1] = arrGains[intOther];
				intOther--;
			}
			arrMoves[intOther + 1] = intCode;
			arrGains[intOther + 1] = intGain;
		}

		return intCount;
	}

	// make the moves from the root to a position's nonoid; returns how many, for unplay()
	function play(intNode_a)
	{
		var intNode = intNode_a;
		var intCount = 0;
		var intIndex;

		while (m_arrPly[intNode] > 0)
		{
			m_arrPath[intCount] = m_arrMove[intNode];
			intCount++;
			intNode = m_arrUp[intNode];
		}
		for (intIndex = intCount - 1; intIndex >= 0; intIndex--)
		{
			m_objChess.push(m_arrPath[intIndex]);
		}

		return intCount;
	}

	// the value for the side to move with the captures played out
	function quiet(intAlpha_a, intBeta_a, intPly_a, intLeft_a)
	{
		var intBest = m_objChess.value();
		var intAlpha = intAlpha_a;
		var arrMoves;
		var arrGains;
		var intCount;
		var intMove = 0;
		var intScore;
		var blnGo;

		m_intNodes++;
		if (intBest < intBeta_a && intLeft_a > 0)
		{
			if (intBest > intAlpha)
			{
				intAlpha = intBest;
			}
			intCount = ordered(intPly_a);
			arrMoves = m_arrBuffers[intPly_a];
			arrGains = m_arrGains[intPly_a];
			blnGo = true;
			while (blnGo && intMove < intCount)
			{
				if (arrGains[intMove] <= 0)
				{
					blnGo = false;
				}
				else
				{
					m_objChess.push(arrMoves[intMove]);
					if (m_objChess.safe())
					{
						intScore = -quiet(-intBeta_a, -intAlpha, intPly_a + 1, intLeft_a - 1);
						if (intScore > intBest)
						{
							intBest = intScore;
							if (intScore > intAlpha)
							{
								intAlpha = intScore;
							}
							if (intScore >= intBeta_a)
							{
								blnGo = false;
							}
						}
					}
					m_objChess.pop();
				}
				intMove++;
			}
		}

		return intBest;
	}

	// where each of the 32 slots is and what it is. A move code names its piece by slot, so nonoids can only
	// be carried to a position whose slots are the same ones (a position set afresh from text numbers them anew).
	function slots()
	{
		var strResult = '|';
		var intSlot;
		var objPiece;

		for (intSlot = 0; intSlot < 32; intSlot++)
		{
			objPiece = m_objChess.piece(intSlot);
			strResult += String.fromCharCode(48 + objPiece.intStatus) + String.fromCharCode(48 + ((objPiece.intStatus === 0) ? 0 : objPiece.intSquare));
		}

		return strResult;
	}

	// an unused nonoid brought into use; -1 when the memory is full
	function spawn(intKind_a, intPly_a, intUp_a, intMove_a, intStatus_a)
	{
		var intNode = -1;
		var intCell;

		if (m_intUsed < m_intPool)
		{
			intNode = m_intUsed;
			m_intUsed++;
			for (intCell = 0; intCell < 9; intCell++)
			{
				m_arrCells[intNode * 27 + intCell] = 3;
				m_arrCells[intNode * 27 + 9 + intCell] = 0;
				m_arrCells[intNode * 27 + 18 + intCell] = 1;
				m_arrChild[intNode * 9 + intCell] = -1;
			}
			m_arrKind[intNode] = intKind_a;
			m_arrPly[intNode] = intPly_a;
			m_arrUp[intNode] = intUp_a;
			m_arrMove[intNode] = intMove_a;
			m_arrStatus[intNode] = intStatus_a;
			m_arrNext[intNode] = intStatus_a;
			m_arrValue[intNode] = 1;
			m_arrFlag[intNode] = 1;		// a position counts as not spawned until it has spawned
		}

		return intNode;
	}

	// the child of a nonoid at a cell, made if it is not there; -1 when the memory is full
	function sprawl(intNode_a, intCell_a, intKind_a, intPly_a)
	{
		var intChild = m_arrChild[intNode_a * 9 + intCell_a];

		if (intChild < 0)
		{
			intChild = spawn(intKind_a, intPly_a, -1, 0, m_intWait);
			if (intChild >= 0)
			{
				m_arrChild[intNode_a * 9 + intCell_a] = intChild;
				m_arrCells[intNode_a * 27 + 9 + intCell_a] = 1;
				m_arrCells[intNode_a * 27 + 18 + intCell_a] = 0;
				m_objState.arrActive.push(intChild);
			}
		}

		return intChild;
	}

	// a new position's step: spawn a nonoid for every legal move (four sprawls deep), or measure itself
	// when the level is not to be spawned
	function stepNew(intNode_a, blnSpawn_a)
	{
		var objState = m_objState;
		var intPly = m_arrPly[intNode_a];
		var intMade = play(intNode_a);
		var arrMoves = buffer(intPly);
		var intCount = m_objChess.pseudo(arrMoves);
		var intLegal = 0;
		var intMove;
		var intCode;
		var intPiece;
		var intA;
		var intB;
		var intC;
		var intD;
		var blnRoom = blnSpawn_a;
		var intBase = ((intPly % 2) === 0) ? objState.intBase : -objState.intBase;

		for (intMove = 0; intMove < intCount; intMove++)
		{
			intCode = arrMoves[intMove];
			m_objChess.push(intCode);
			if (m_objChess.safe())
			{
				intLegal++;
				if (blnRoom)
				{
					intPiece = Math.floor(intCode / 81);
					intA = sprawl(intNode_a, Math.floor(intPiece / 9), 1, intPly);
					intB = (intA >= 0) ? sprawl(intA, intPiece % 9, 2, intPly) : -1;
					intC = (intB >= 0) ? sprawl(intB, Math.floor(intCode / 9) % 9, 3, intPly) : -1;
					intD = (intC >= 0) ? spawn(0, intPly + 1, intNode_a, intCode, m_intNew) : -1;
					if (intD >= 0)
					{
						m_arrChild[intC * 9 + (intCode % 9)] = intD;
						m_arrCells[intC * 27 + 9 + (intCode % 9)] = 1;
						m_arrCells[intC * 27 + 18 + (intCode % 9)] = 0;
						objState.arrActive.push(intD);
						objState.intSpawned++;
					}
					else
					{
						// the memory ran out part way through this position: what it has is measured where it stands
						blnRoom = false;
					}
				}
			}
			m_objChess.pop();
		}
		if (intLegal === 0)
		{
			m_arrValue[intNode_a] = m_objChess.check() ? 0 : 1;
			m_arrNext[intNode_a] = m_intDone;
			m_arrFlag[intNode_a] = 2;
		}
		else if (blnSpawn_a && blnRoom)
		{
			m_arrNext[intNode_a] = m_intWait;
			m_arrFlag[intNode_a] = 0;
			if (intPly + 1 > objState.intDeepest)
			{
				objState.intDeepest = intPly + 1;
			}
		}
		else
		{
			m_arrValue[intNode_a] = trit(quiet(-m_intInfinity, m_intInfinity, intPly, m_intQuietDepth), intBase);
			m_arrNext[intNode_a] = m_intDone;
			m_arrFlag[intNode_a] = 1;
			objState.intMeasured++;
		}
		while (intMade > 0)
		{
			m_objChess.pop();
			intMade--;
		}
	}

	// a waiting nonoid's step: take in the children that had settled by the end of the tick before, and
	// settle when one cell wins or none is still waited for
	function stepWait(intNode_a)
	{
		var intBase = intNode_a * 27;
		var intBest = 0;
		var intWaiting = 0;
		var intCell;
		var intChild;
		var intValue;

		for (intCell = 0; intCell < 9; intCell++)
		{
			if (m_arrCells[intBase + 9 + intCell] === 1)
			{
				intChild = m_arrChild[intNode_a * 9 + intCell];
				if (m_arrStatus[intChild] === m_intDone)
				{
					intValue = (m_arrKind[intNode_a] === 3) ? (2 - m_arrValue[intChild]) : m_arrValue[intChild];
					m_arrCells[intBase + intCell] = intValue;
					m_arrCells[intBase + 9 + intCell] = 2;
				}
				else
				{
					intWaiting++;
				}
			}
			if (m_arrCells[intBase + 9 + intCell] === 2 && m_arrCells[intBase + intCell] > intBest)
			{
				intBest = m_arrCells[intBase + intCell];
			}
		}
		if (intBest === 2 || intWaiting === 0)
		{
			for (intCell = 0; intCell < 9 && intWaiting > 0; intCell++)
			{
				if (m_arrCells[intBase + 9 + intCell] === 1)
				{
					m_arrCells[intBase + 18 + intCell] = 2;
				}
			}
			m_arrValue[intNode_a] = intBest;
			m_arrNext[intNode_a] = m_intDone;
		}
	}

	// one tick of the kernel: every nonoid in use does its step, then all the new states take effect at once
	function tick()
	{
		var objState = m_objState;
		var arrActive = objState.arrActive;
		var intCount = arrActive.length;
		var arrStill = [];
		var intNew = 0;
		var intIndex;
		var intNode;
		var intWidth = 0;
		var intWarps = 0;
		var blnSpawn;

		m_intStamp++;
		objState.intStamp = m_intStamp;
		// is there room for the whole next level, going by what a position of the last level took
		for (intIndex = 0; intIndex < intCount; intIndex++)
		{
			intNew += (m_arrStatus[arrActive[intIndex]] === m_intNew) ? 1 : 0;
		}
		blnSpawn = (intNew > 0) && ((m_intUsed + intNew * objState.numEach * 1.2) <= m_intPool) && (objState.intDeepest < 60);
		objState.intUsedBefore = m_intUsed;
		objState.arrActive = arrStill;
		for (intIndex = 0; intIndex < intCount; intIndex++)
		{
			intNode = arrActive[intIndex];
			if (m_arrStatus[intNode] === m_intNew)
			{
				stepNew(intNode, blnSpawn);
				intWidth++;
			}
			else if (m_arrStatus[intNode] === m_intWait)
			{
				stepWait(intNode);
				intWidth++;
			}
			if (m_arrWarp[Math.floor(intNode / m_intWarp)] !== objState.intStamp)
			{
				m_arrWarp[Math.floor(intNode / m_intWarp)] = objState.intStamp;
				intWarps++;
			}
		}
		// the tick ends: the new states take effect
		for (intIndex = 0; intIndex < intCount; intIndex++)
		{
			intNode = arrActive[intIndex];
			m_arrStatus[intNode] = m_arrNext[intNode];
			if (m_arrStatus[intNode] !== m_intDone)
			{
				arrStill.push(intNode);
			}
		}
		if (blnSpawn && intNew > 0)
		{
			objState.numEach = Math.max(8, (m_intUsed - objState.intUsedBefore) / intNew);
		}
		objState.intTicks++;
		objState.intSteps += intWidth;
		objState.arrWidths.push(intWidth);
		objState.arrWarps.push(intWarps);
		objState.intWarpsWorking += intWarps;
		if (intWidth > objState.intPeak)
		{
			objState.intPeak = intWidth;
		}
		objState.intNodes = m_intNodes;
		if (m_arrStatus[0] === m_intDone || arrStill.length === 0)
		{
			finish();
		}
	}

	function trit(intValue_a, intBase_a)
	{
		return (intValue_a > intBase_a + m_intMargin) ? 2 : ((intValue_a < intBase_a - m_intMargin) ? 0 : 1);
	}

	// the memory as a picture: every nonoid a dot in the order it was brought into use, so each level of the
	// wave is a band; under it, how many nonoids stepped in each tick
	this.draw = function(objContext_a, intWidth_a, intHeight_a)
	{
		var objState = m_objState;
		var arrColours = [[166, 58, 48], [141, 125, 54], [47, 138, 74]];
		var intChart = 70;
		var intTop = 18;
		var intAreaH = intHeight_a - intTop - intChart - 8;
		var intSide = Math.max(1, Math.floor(Math.sqrt((intWidth_a - 8) * intAreaH / m_intPool)));
		var intAcross = Math.max(1, Math.floor((intWidth_a - 8) / intSide));
		var intDown = Math.ceil(m_intPool / intAcross);
		var objImage;
		var arrData;
		var objInner;
		var intNode;
		var intAt;
		var arrColour;
		var intTick;
		var intMost = 1;
		var numBar;

		objContext_a.fillStyle = '#0e1116';
		objContext_a.fillRect(0, 0, intWidth_a, intHeight_a);
		objContext_a.textBaseline = 'middle';
		objContext_a.textAlign = 'left';
		objContext_a.font = '12px sans-serif';
		objContext_a.fillStyle = '#c9d2de';
		objContext_a.fillText('tick ' + objState.intTicks + ': ' + m_intUsed + ' of ' + m_intPool + ' nonoids in use, ' + objState.arrActive.length + ' still working, ' + objState.intDeepest + ' moves deep' + (objState.blnDone ? ': settled' : ''), 4, 9);
		if (m_objCanvas === null)
		{
			m_objCanvas = document.createElement('canvas');
		}
		m_objCanvas.width = intAcross;
		m_objCanvas.height = intDown;
		objInner = m_objCanvas.getContext('2d');
		objImage = objInner.createImageData(intAcross, intDown);
		arrData = objImage.data;
		for (intNode = 0; intNode < m_intPool; intNode++)
		{
			intAt = intNode * 4;
			if (intNode >= m_intUsed)
			{
				arrColour = [27, 34, 46];			// unused
			}
			else if (m_arrStatus[intNode] === m_intNew)
			{
				arrColour = [255, 227, 107];		// just spawned
			}
			else if (m_arrStatus[intNode] === m_intWait)
			{
				arrColour = [70, 110, 170];			// waiting for its children
			}
			else
			{
				arrColour = arrColours[m_arrValue[intNode]];
			}
			arrData[intAt] = arrColour[0];
			arrData[intAt + 1] = arrColour[1];
			arrData[intAt + 2] = arrColour[2];
			arrData[intAt + 3] = 255;
		}
		objInner.putImageData(objImage, 0, 0);
		objContext_a.imageSmoothingEnabled = false;
		objContext_a.drawImage(m_objCanvas, 4, intTop, intAcross * intSide, Math.min(intAreaH, intDown * intSide));
		// the width of each tick
		for (intTick = 0; intTick < objState.arrWidths.length; intTick++)
		{
			intMost = Math.max(intMost, objState.arrWidths[intTick]);
		}
		objContext_a.fillStyle = '#8f9cae';
		objContext_a.fillText('nonoids stepping in each tick (most ' + intMost + ')', 4, intHeight_a - intChart - 2);
		numBar = Math.max(2, Math.min(24, Math.floor((intWidth_a - 8) / Math.max(1, objState.arrWidths.length))));
		for (intTick = 0; intTick < objState.arrWidths.length; intTick++)
		{
			objContext_a.fillStyle = '#4a7fc0';
			objContext_a.fillRect(4 + intTick * numBar, intHeight_a - 4 - Math.max(1, Math.round((intChart - 16) * objState.arrWidths[intTick] / intMost)), numBar - 1, Math.max(1, Math.round((intChart - 16) * objState.arrWidths[intTick] / intMost)));
		}
	};

	// the best of my moves as a table, the parallelism, the count of the predictions checked
	this.html = function()
	{
		var objState = m_objState;
		var strHtml = '<table class="gsTable"><tr><th class="gsCell">my move</th><th class="gsCell">settled as</th><th class="gsCell">' + ((m_objWeigher !== null) ? 'worth (trit...nudges)' : 'quick value') + '</th></tr>';
		var intMove;

		for (intMove = 0; intMove < objState.arrMoves.length && intMove < 6; intMove++)
		{
			strHtml += '<tr><td class="gsCell">' + objState.arrMoves[intMove].strText + ((intMove === 0) ? ' *' : '') + '</td><td class="gsCell">' + ((objState.arrMoves[intMove].intTrit >= 0) ? m_arrNames[objState.arrMoves[intMove].intTrit] : 'not needed') + '</td><td class="gsCell">' + ((objState.arrMoves[intMove].objWorth !== null) ? objState.arrMoves[intMove].objWorth.toString() : objState.arrMoves[intMove].intQuick) + '</td></tr>';
		}
		strHtml += '</table>';
		strHtml += '<div class="gsLevelLine">' + objState.intTicks + ' ticks, ' + objState.intSteps + ' steps: ' + (objState.intSteps / Math.max(1, objState.intTicks)).toFixed(0) + ' nonoids at once on average, ' + objState.intPeak + ' at most. One thread takes the steps; a parallel machine takes the ticks.</div>';
		strHtml += '<div class="gsLevelLine">on the clock: ' + m_arrWarp.length + ' warps of ' + m_intWarp + ' run every tick; ' + objState.intWarpsWorking + ' warp ticks had work in them, ' + (objState.intTicks * m_arrWarp.length - objState.intWarpsWorking) + ' ran idle. Carried over from the last move: ' + objState.intCarried + ' nonoids.</div>';
		strHtml += '<div class="gsLevelLine">' + m_intUsed + ' of ' + m_intPool + ' nonoids used (' + (m_intPool * m_intBytesEach / 1048576).toFixed(1) + ' MB taken once), ' + objState.intDeepest + ' moves deep, ' + objState.intMeasured + ' positions measured, ' + objState.intNodes + ' nodes</div>';
		strHtml += '<div class="gsLevelLine">predictions checked ' + m_objTally.intChecked + ': the reply was one spawned in ' + m_objTally.intCovered + ', the one named in ' + m_objTally.intExpected + '; held ' + m_objTally.intHeld + ', better ' + m_objTally.intBetter + ', worse ' + m_objTally.intWorse + '</div>';
		strHtml += '<div class="gsLevelLine">Picture: the memory, a dot a nonoid. Dark unused, yellow spawned, blue waiting, red / olive / green settled as loses / even / wins.</div>';

		return strHtml;
	};

	this.lines = function()
	{
		var arrResult = m_objState.arrLines;

		m_objState.arrLines = [];

		return arrResult;
	};

	this.result = function()
	{
		return { intMove: m_objState.intMove, intScore: m_objState.intBase + (m_objState.intValue - 1) * m_intMargin, intNodes: m_objState.intNodes, intReach: m_objState.intDeepest };
	};

	// { numMegabytes: 16, intPly }. intPlies is not used: the wave goes down until the memory has no room
	// for another whole level. The memory is taken when first started, and again only if the size changes.
	this.start = function(objOptions_a)
	{
		var objOptions = objOptions_a || {};
		var numMegabytes = (objOptions.numMegabytes === undefined) ? 16 : objOptions.numMegabytes;
		var objPrediction = m_arrPredictions[m_objChess.side()];
		var arrLines = [];
		var intBase;

		if (m_arrCells === null || m_intPool !== Math.max(64, Math.floor(numMegabytes * 1048576 / m_intBytesEach)))
		{
			allocate(numMegabytes);
		}
		m_intNodes = 0;
		m_intUsed = 0;			// every nonoid is unused again; the memory itself stays
		intBase = quiet(-m_intInfinity, m_intInfinity, 0, m_intQuietDepth);
		if (objPrediction !== null)
		{
			if (objOptions.intPly !== undefined && objOptions.intPly === objPrediction.intPly + 2)
			{
				arrLines.push(checkPrediction(objPrediction, intBase));
			}
			m_arrPredictions[m_objChess.side()] = null;
		}
		m_objState = {
			intPly: (objOptions.intPly === undefined) ? -1 : objOptions.intPly,
			intBase: intBase,
			arrActive: [],
			arrMoves: [],
			arrWidths: [],
			arrWarps: [],
			intWarpsWorking: 0,
			intCarried: 0,
			intStamp: 0,
			arrLines: arrLines,
			numEach: 60,
			intUsedBefore: 0,
			intTicks: 0,
			intSteps: 0,
			intPeak: 0,
			intSpawned: 0,
			intMeasured: 0,
			intDeepest: 0,
			intWitness: -1,
			intMove: -1,
			intValue: 1,
			intNodes: 0,
			blnDone: false
		};
		if (m_objHeld !== null && m_objHeld[key() + slots()] !== undefined)
		{
			m_objState.intCarried = carry(m_objHeld[key() + slots()]);
		}
		else
		{
			m_objState.arrActive.push(spawn(0, 0, -1, 0, m_intNew));
		}
		m_objHeld = null;

		return this;
	};

	this.state = function()
	{
		return m_objState;
	};

	// a slice is whole ticks; a slice of a millisecond or less is one tick, so the slowest pace shows each
	this.step = function(numMilliseconds_a)
	{
		var numStart = new Date().getTime();
		var blnGo = !m_objState.blnDone;

		while (blnGo)
		{
			tick();
			if (m_objState.blnDone)
			{
				blnGo = false;
			}
			else if (numMilliseconds_a !== undefined && (numMilliseconds_a <= 1 || (new Date().getTime() - numStart) >= numMilliseconds_a))
			{
				blnGo = false;
			}
		}

		return m_objState.blnDone;
	};

	// the count of the predictions checked so far
	this.tally = function()
	{
		return m_objTally;
	};
}

jchessMethodRegister({
	strName: 'wave',
	strTitle: 'nonoid wave',
	strNote: 'The parallel design pretended: the memory is full of unused nonoids from the start, every legal move is spawned level by level until it is full, and the trits come back up tick by tick.',
	create: function(objChess_a) { return new JChessWave(objChess_a); }
});
