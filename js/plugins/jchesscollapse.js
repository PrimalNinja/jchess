// jchesscollapse.js - a method plugin: the nonoid collapse.
// A 9 x 9 x 9 cuboid of trits (my 9 moves, their 9 replies to each, my 9 answers to each of those) that
// starts with every cell unknown. Cells are measured one at a time (0 loses, 1 even, 2 wins against where I
// stand now), and each measurement collapses what it can: a row (my answers to one reply) is settled as soon
// as one answer is good enough, a plane (one of my moves) is settled as soon as one reply holds it down far
// enough, and the cuboid is settled as soon as one plane wins. Cells nobody needed stay unmeasured, each with
// the collapse that made it unneeded. No number goes up the cuboid, only trits.
// Every settled value keeps its cause: the reply that held a plane where it is, and my answer to that reply.
// Each choice is also kept as a prediction and checked two plies later against what really happened.
// It uses only the engine's public members. Needs jchess.js and jchessmethods.js loaded first.
// © 2026 Cyborg Unicorn Pty Ltd

// objWeigher_a, optional: something with weight(code), 0 to 1, for a move of the side to move. When given,
// the 9 at each level are the 9 heaviest by it in place of the 9 that leave the best position.
function JChessCollapse(objChess_a, objWeigher_a)
{
	var m_objChess = objChess_a;
	var m_objWeigher = objWeigher_a || null;
	var m_intUnknown = 3;			// a cell not yet measured
	var m_intAbsent = 4;			// a cell with no move behind it
	var m_intUnneeded = 5;			// a cell that a collapse made unneeded
	var m_intQuietDepth = 8;
	var m_intInfinity = 1000000;
	var m_arrBuffers = [];
	var m_arrGains = [];
	var m_arrPredictions = [null, null];		// the last choice of each side, to check when that side moves again
	var m_objTally = { intChecked: 0, intCovered: 0, intExpected: 0, intHeld: 0, intBetter: 0, intWorse: 0 };
	var m_arrNames = ['loses', 'even', 'wins'];
	var m_objState = null;
	var m_objDone = null;			// the last round finished, when there is more than one
	var m_objRun = null;			// the options of this move
	var m_intNodes = 0;
	var m_intTick = 0;
	var m_numUsed = 0;
	var m_numStepStart = 0;
	var m_blnStop = false;

	function buffer(intPly_a)
	{
		while (m_arrBuffers.length <= intPly_a)
		{
			m_arrBuffers.push(new Int16Array(256));
			m_arrGains.push(new Int32Array(256));
		}

		return m_arrBuffers[intPly_a];
	}

	// the 9 moves the side to move would look at first, as { intCode, strText }: each legal move is made, the
	// position valued as it stands for the side that made it, and the best 9 kept in that order.
	// blnQuiet_a: value it with the captures played out (dearer, used for my own 9 at the top only).
	// A move that mates goes first whatever its value.
	function candidates(intPly_a, blnQuiet_a, blnText_a)
	{
		var arrMoves = buffer(intPly_a);
		var intCount = m_objChess.pseudo(arrMoves);
		var arrResult = [];
		var intMove;
		var intCode;
		var numWeight = 0;

		for (intMove = 0; intMove < intCount; intMove++)
		{
			intCode = arrMoves[intMove];
			if (m_objWeigher !== null)
			{
				numWeight = m_objWeigher.weight(intCode);
			}
			m_objChess.push(intCode);
			if (m_objChess.safe())
			{
				m_intNodes++;
				if (m_objChess.check() && !replies(intPly_a + 1))
				{
					arrResult.push({ intCode: intCode, strText: '', intOrder: m_intInfinity });
				}
				else if (m_objWeigher !== null)
				{
					arrResult.push({ intCode: intCode, strText: '', intOrder: Math.round(numWeight * 1000000) });
				}
				else
				{
					arrResult.push({ intCode: intCode, strText: '', intOrder: blnQuiet_a ? -quiet(-m_intInfinity, m_intInfinity, intPly_a + 1, m_intQuietDepth) : -m_objChess.value() });
				}
			}
			m_objChess.pop();
		}
		arrResult.sort(function(objA_a, objB_a)
		{
			return (objB_a.intOrder - objA_a.intOrder) || (objA_a.intCode - objB_a.intCode);
		});
		arrResult.length = Math.min(9, arrResult.length);
		for (intMove = 0; blnText_a && intMove < arrResult.length; intMove++)
		{
			arrResult[intMove].strText = m_objChess.moveText(arrResult[intMove].intCode);
		}

		return arrResult;
	}

	// a prediction of this side's from two plies back: what did the other side really do, and where do I stand
	function checkPrediction(objPrediction_a, intBase_a)
	{
		var strKey = key();
		var intReply = -1;
		var intIndex;
		var intNow = trit(intBase_a, objPrediction_a.intBase, objPrediction_a.intMargin);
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
			strLine += ': the reply played was not one of the 9 looked at';
		}
		else
		{
			m_objTally.intCovered++;
			strLine += ': the reply ' + objPrediction_a.arrReplies[intReply] + ' was one of the 9';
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

	// with a time given: every so many nodes, look at the clock; past the time, everything unwinds.
	// The first round is always finished.
	function clock()
	{
		m_intTick--;
		if (m_intTick <= 0)
		{
			m_intTick = 40;
			if (m_objRun.numTime !== undefined && m_objState.intRound > 1 && (m_numUsed + new Date().getTime() - m_numStepStart) >= m_objRun.numTime)
			{
				m_blnStop = true;
			}
		}
	}

	// the cuboid is settled: the rest of the planes are unneeded, the choice is kept as a prediction
	function closeCuboid()
	{
		var objState = m_objState;
		var intX;
		var intY;
		var objPlane;
		var objRow;
		var arrKeys = [];
		var arrReplies = [];
		var strLine;

		for (intX = objState.intX; intX < 9; intX++)
		{
			unneeded(intX, 0, 0, 3);
		}
		objState.blnDone = true;
		objState.intCell = -1;
		if (objState.intBest >= 0)
		{
			objPlane = objState.arrPlanes[objState.intBest];
			objState.intMove = objState.arrX[objState.intBest].intCode;
			objState.intValue = objPlane.intValue;
			strLine = '  ' + ((objState.intRound > 1) ? ('round ' + objState.intRound + ' (' + (objState.intRound * 3) + ' moves deep): ') : '') + objState.arrX[objState.intBest].strText + ' = ' + m_arrNames[objPlane.intValue];
			if (objPlane.intWitness >= 0)
			{
				objRow = objPlane.arrRows[objPlane.intWitness];
				strLine += ': held there by the reply ' + objState.arrY[objState.intBest][objPlane.intWitness].strText;
				strLine += (objRow.intWitness >= 0) ? (', my best answer to it ' + objState.arrZ[objState.intBest][objPlane.intWitness][objRow.intWitness].strText) : ', which leaves me no move';
			}
			else
			{
				strLine += ': ' + (objPlane.strNote || 'no reply holds it lower');
			}
			objState.arrLines.push(strLine);
			objState.arrLines.push('  ' + objState.intMeasured + ' cells measured of ' + objState.intPossible + ' with moves behind them; never needed: ' + objState.arrUnneeded[1] + ' by a row settling, ' + objState.arrUnneeded[2] + ' by a plane settling, ' + objState.arrUnneeded[3] + ' by the cuboid settling');
			m_objChess.push(objState.intMove);
			for (intY = 0; intY < objState.arrY[objState.intBest].length; intY++)
			{
				m_objChess.push(objState.arrY[objState.intBest][intY].intCode);
				arrKeys.push(key());
				arrReplies.push(objState.arrY[objState.intBest][intY].strText);
				m_objChess.pop();
			}
			m_objChess.pop();
			m_arrPredictions[m_objChess.side()] = { intPly: objState.intPly, intBase: objState.intBase, intMargin: objState.intMargin, intValue: objPlane.intValue, strMove: objState.arrX[objState.intBest].strText, intWitness: objPlane.intWitness, arrKeys: arrKeys, arrReplies: arrReplies };
		}
	}

	// a plane is settled. blnExact_a false: it was dropped knowing only that it is no better than intValue.
	function closePlane(blnExact_a)
	{
		var objState = m_objState;
		var objPlane = objState.arrPlanes[objState.intX];

		objPlane.blnClosed = true;
		objPlane.blnExact = blnExact_a;
		objPlane.intValue = objPlane.intHigh;
		unneeded(objState.intX, objState.intY, 0, 2);
		if (blnExact_a && (objState.intBest < 0 || objPlane.intValue > objState.arrPlanes[objState.intBest].intValue))
		{
			objState.intBest = objState.intX;
		}
		objState.intX++;
		objState.intY = 0;
		objState.intZ = 0;
		if (objState.intX >= objState.arrX.length || (objState.intBest >= 0 && objState.arrPlanes[objState.intBest].intValue === 2))
		{
			closeCuboid();
		}
	}

	// a row is settled. blnExact_a false: it was stopped knowing only that it is at least intValue.
	function closeRow(blnExact_a)
	{
		var objState = m_objState;
		var objPlane = objState.arrPlanes[objState.intX];
		var objRow = objPlane.arrRows[objState.intY];
		var intBestValue = (objState.intBest >= 0) ? objState.arrPlanes[objState.intBest].intValue : -1;

		objRow.blnClosed = true;
		objRow.blnExact = blnExact_a;
		objRow.intValue = objRow.intLow;
		unneeded(objState.intX, objState.intY, objState.intZ, 1);
		if (objRow.intValue < objPlane.intHigh)
		{
			// this reply holds the plane lower than any reply before it: it is now the cause of the plane's value
			objPlane.intHigh = objRow.intValue;
			objPlane.intWitness = objState.intY;
		}
		objState.intY++;
		objState.intZ = 0;
		if (objState.intY >= objState.arrY[objState.intX].length)
		{
			closePlane(true);
		}
		else if (objPlane.intHigh === 0)
		{
			closePlane(true);
		}
		else if (objPlane.intHigh <= intBestValue)
		{
			closePlane(false);
		}
	}

	// a whole cuboid under a cell, collapsed the same way but not kept: the trit for the side to move, three
	// moves deep for each round. This is 9 creating 9 each: at the last round a cell is measured, before
	// that a cell is another cuboid, seen from the other side.
	function cube(intPly_a, intRounds_a, intBase_a)
	{
		var arrX = candidates(intPly_a, false, false);
		var arrY;
		var arrZ;
		var intBest = -1;
		var intX = 0;
		var intY;
		var intZ;
		var intHigh;
		var intLow;
		var intCell;
		var blnCheck;

		clock();
		if (arrX.length === 0)
		{
			intBest = m_objChess.check() ? 0 : 1;
		}
		while (intX < arrX.length && intBest < 2 && !m_blnStop)
		{
			m_objChess.push(arrX[intX].intCode);
			arrY = candidates(intPly_a + 1, false, false);
			blnCheck = m_objChess.check();
			intHigh = 2;
			if (arrY.length === 0)
			{
				intHigh = blnCheck ? 2 : 1;
			}
			intY = 0;
			while (intY < arrY.length && intHigh > 0 && intHigh > intBest && !m_blnStop)
			{
				m_objChess.push(arrY[intY].intCode);
				arrZ = candidates(intPly_a + 2, false, false);
				intLow = 0;
				if (arrZ.length === 0)
				{
					intLow = m_objChess.check() ? 0 : 1;
				}
				intZ = 0;
				while (intZ < arrZ.length && intLow < 2 && (intLow < intHigh || intZ === 0) && !m_blnStop)
				{
					m_objChess.push(arrZ[intZ].intCode);
					clock();
					if (intRounds_a <= 1)
					{
						intCell = trit(-quiet(-m_intInfinity, m_intInfinity, intPly_a + 3, m_intQuietDepth), intBase_a, m_objState.intMargin);
					}
					else
					{
						intCell = 2 - cube(intPly_a + 3, intRounds_a - 1, -intBase_a);
					}
					m_objChess.pop();
					if (intCell > intLow)
					{
						intLow = intCell;
					}
					intZ++;
				}
				m_objChess.pop();
				if (intLow < intHigh)
				{
					intHigh = intLow;
				}
				intY++;
			}
			m_objChess.pop();
			if (intHigh > intBest)
			{
				intBest = intHigh;
			}
			intX++;
		}

		return intBest;
	}

	// a cuboid with every cell unknown, for the round given
	function fresh(intRound_a, intBase_a, arrLines_a)
	{
		var arrCells = new Uint8Array(729);
		var arrPlanes = [];
		var arrY = [];
		var arrZ = [];
		var arrRows;
		var intX;
		var intY;

		for (intX = 0; intX < 729; intX++)
		{
			arrCells[intX] = m_intUnknown;
		}
		for (intX = 0; intX < 9; intX++)
		{
			arrRows = [];
			arrZ.push([]);
			for (intY = 0; intY < 9; intY++)
			{
				arrRows.push({ blnOpen: false, blnClosed: false, blnExact: false, intLow: 0, intValue: 0, intWitness: -1 });
				arrZ[intX].push(null);
			}
			arrPlanes.push({ blnOpen: false, blnClosed: false, blnExact: false, intHigh: 2, intValue: 0, intWitness: -1, strNote: '', arrRows: arrRows });
			arrY.push(null);
		}
		m_objState = {
			intRound: intRound_a,
			intMargin: m_objRun.intMargin,
			intPly: m_objRun.intPly,
			intBase: intBase_a,
			arrX: [],
			arrY: arrY,
			arrZ: arrZ,
			arrCells: arrCells,
			arrWhy: new Uint8Array(729),
			arrPlanes: arrPlanes,
			arrUnneeded: [0, 0, 0, 0],
			arrLines: arrLines_a,
			intX: 0,
			intY: 0,
			intZ: 0,
			intCell: -1,
			intBest: -1,
			intMove: -1,
			intValue: 1,
			intMeasured: 0,
			intPossible: 0,
			intNodes: 0,
			blnDone: false
		};
		m_objState.arrX = candidates(0, true, true);
		m_objState.intPossible = m_objState.arrX.length * 81;
		m_objState.intNodes = m_intNodes;
	}

	// the position as it counts for telling two apart: the board, the side to move, castling, en passant
	function key()
	{
		return m_objChess.fen().split(' ').slice(0, 4).join(' ');
	}

	// measure one cell: the three moves made, the captures played out, the value against where I stand now
	function measure()
	{
		var objState = m_objState;
		var intX = objState.intX;
		var intY = objState.intY;
		var intZ = objState.intZ;
		var objPlane = objState.arrPlanes[intX];
		var objRow = objPlane.arrRows[intY];
		var intCell = (intX * 9 + intY) * 9 + intZ;
		var intValue;
		var intTrit;

		m_objChess.push(objState.arrX[intX].intCode);
		m_objChess.push(objState.arrY[intX][intY].intCode);
		m_objChess.push(objState.arrZ[intX][intY][intZ].intCode);
		if (objState.intRound <= 1)
		{
			intValue = -quiet(-m_intInfinity, m_intInfinity, 3, m_intQuietDepth);
			intTrit = trit(intValue, objState.intBase, objState.intMargin);
		}
		else
		{
			intTrit = 2 - cube(3, objState.intRound - 1, -objState.intBase);
		}
		m_objChess.pop();
		m_objChess.pop();
		m_objChess.pop();
		if (!m_blnStop)
		{
		objState.arrCells[intCell] = intTrit;
		objState.intCell = intCell;
		objState.intMeasured++;
		if (intTrit > objRow.intLow || objRow.intWitness < 0)
		{
			objRow.intLow = intTrit;
			objRow.intWitness = intZ;
		}
		objState.intZ++;
		if (objState.intZ >= objState.arrZ[intX][intY].length)
		{
			closeRow(true);
		}
		else if (objRow.intLow === 2)
		{
			closeRow(true);
		}
		else if (objRow.intLow >= objPlane.intHigh)
		{
			// one answer already does as well as the plane can: the other answers cannot change the plane
			closeRow(false);
		}
		}
	}

	// start a plane: their 9 replies to my move, or the plane settled at once when they have none
	function openPlane()
	{
		var objState = m_objState;
		var intX = objState.intX;
		var objPlane = objState.arrPlanes[intX];
		var intY;
		var blnCheck;

		m_objChess.push(objState.arrX[intX].intCode);
		objState.arrY[intX] = candidates(1, false, true);
		blnCheck = m_objChess.check();
		m_objChess.pop();
		objPlane.blnOpen = true;
		for (intY = objState.arrY[intX].length; intY < 9; intY++)
		{
			objState.intPossible -= 9;
		}
		if (objState.arrY[intX].length === 0)
		{
			objPlane.intHigh = blnCheck ? 2 : 1;
			objPlane.strNote = blnCheck ? 'it is mate' : 'it is stalemate';
			closePlane(true);
		}
	}

	// start a row: my 9 answers to their reply, or the row settled at once when I have none
	function openRow()
	{
		var objState = m_objState;
		var intX = objState.intX;
		var intY = objState.intY;
		var objRow = objState.arrPlanes[intX].arrRows[intY];
		var blnCheck;

		m_objChess.push(objState.arrX[intX].intCode);
		m_objChess.push(objState.arrY[intX][intY].intCode);
		objState.arrZ[intX][intY] = candidates(2, false, true);
		blnCheck = m_objChess.check();
		m_objChess.pop();
		m_objChess.pop();
		objRow.blnOpen = true;
		objState.intPossible -= (9 - objState.arrZ[intX][intY].length);
		if (objState.arrZ[intX][intY].length === 0)
		{
			objRow.intLow = blnCheck ? 0 : 1;
			closeRow(true);
		}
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

	// is there, as far as is known, a move behind this cell (lists not yet made count as 9)
	function present(intX_a, intY_a, intZ_a)
	{
		var objState = m_objState;
		var blnResult = (intX_a < objState.arrX.length);

		if (blnResult && objState.arrY[intX_a] !== null)
		{
			blnResult = (intY_a < objState.arrY[intX_a].length);
			if (blnResult && objState.arrZ[intX_a][intY_a] !== null)
			{
				blnResult = (intZ_a < objState.arrZ[intX_a][intY_a].length);
			}
		}

		return blnResult;
	}

	// the value for the side to move with the captures played out, so nothing is valued in the middle of an exchange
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

	// has the side to move any move at all
	function replies(intPly_a)
	{
		var arrMoves = buffer(intPly_a);
		var intCount = m_objChess.pseudo(arrMoves);
		var intMove = 0;
		var blnResult = false;

		while (!blnResult && intMove < intCount)
		{
			m_objChess.push(arrMoves[intMove]);
			blnResult = m_objChess.safe();
			m_objChess.pop();
			intMove++;
		}

		return blnResult;
	}

	function trit(intValue_a, intBase_a, intMargin_a)
	{
		return (intValue_a > intBase_a + intMargin_a) ? 2 : ((intValue_a < intBase_a - intMargin_a) ? 0 : 1);
	}

	// one unit of work: open a plane, open a row, or measure a cell
	function unit()
	{
		var objState = m_objState;

		if (objState.arrX.length === 0)
		{
			objState.blnDone = true;
		}
		else if (!objState.arrPlanes[objState.intX].blnOpen)
		{
			openPlane();
		}
		else if (!objState.arrPlanes[objState.intX].arrRows[objState.intY].blnOpen)
		{
			openRow();
		}
		else
		{
			measure();
		}
		objState.intNodes = m_intNodes;
	}

	// every cell from here to the end of its row (1), plane (2) or the cuboid (3) that is still unknown and
	// has, or may have, a move behind it was never needed: mark it with the collapse that made it so
	function unneeded(intX_a, intY_a, intZ_a, intWhy_a)
	{
		var objState = m_objState;
		var intY;
		var intZ;
		var intCell;
		var intLastY = (intWhy_a === 1) ? intY_a : 8;

		for (intY = intY_a; intY <= intLastY; intY++)
		{
			for (intZ = (intY === intY_a) ? intZ_a : 0; intZ < 9; intZ++)
			{
				intCell = (intX_a * 9 + intY) * 9 + intZ;
				if (objState.arrCells[intCell] === m_intUnknown && present(intX_a, intY, intZ))
				{
					objState.arrCells[intCell] = m_intUnneeded;
					objState.arrWhy[intCell] = intWhy_a;
					objState.arrUnneeded[intWhy_a]++;
				}
			}
		}
	}

	// the 9 planes, 3 across: in each, a line is one reply and its 9 cells are my answers to it
	this.draw = function(objContext_a, intWidth_a, intHeight_a)
	{
		var objState = m_objState;
		var arrColours = ['#a63a30', '#8d7d36', '#2f8a4a'];
		var arrWhy = ['', '#3a4658', '#2b3443', '#1d242f'];
		var intTop = 18;
		var intCell = Math.max(3, Math.floor(Math.min((intWidth_a - 16) / 3 / 11.5, (intHeight_a - intTop - 6) / 3 / 10.6)));
		var intPlaneW = Math.floor((intWidth_a - 8) / 3);
		var intPlaneH = Math.floor((intHeight_a - intTop) / 3);
		var intX;
		var intY;
		var intZ;
		var intLeft;
		var intUp;
		var intState;
		var objPlane;
		var objRow;
		var intIndex;
		var strTitle;

		objContext_a.fillStyle = '#0e1116';
		objContext_a.fillRect(0, 0, intWidth_a, intHeight_a);
		objContext_a.textBaseline = 'middle';
		objContext_a.textAlign = 'left';
		objContext_a.font = '12px sans-serif';
		objContext_a.fillStyle = '#c9d2de';
		objContext_a.fillText(((objState.intRound > 1) ? ('round ' + objState.intRound + ', ' + (objState.intRound * 3) + ' moves deep: ') : '') + objState.intMeasured + ' cells measured, ' + (objState.arrUnneeded[1] + objState.arrUnneeded[2] + objState.arrUnneeded[3]) + ' never needed, of ' + objState.intPossible + (objState.blnDone ? ': settled' : ''), 4, 9);
		objContext_a.font = Math.max(8, Math.min(12, intCell)) + 'px monospace';
		for (intX = 0; intX < 9; intX++)
		{
			intLeft = 4 + (intX % 3) * intPlaneW;
			intUp = intTop + Math.floor(intX / 3) * intPlaneH;
			objPlane = objState.arrPlanes[intX];
			strTitle = (intX < objState.arrX.length) ? objState.arrX[intX].strText : '-';
			if (objPlane.blnClosed)
			{
				strTitle += objPlane.blnExact ? (' = ' + m_arrNames[objPlane.intValue]) : (' dropped, ' + m_arrNames[objPlane.intValue] + ' at best');
			}
			objContext_a.fillStyle = (objState.blnDone && intX === objState.intBest) ? '#ffffff' : ((intX === objState.intX && !objState.blnDone) ? '#e8d27a' : '#8f9cae');
			objContext_a.fillText(strTitle, intLeft, intUp + Math.floor(intCell * 0.7));
			intUp += Math.floor(intCell * 1.5);
			for (intY = 0; intY < 9; intY++)
			{
				objRow = objPlane.arrRows[intY];
				for (intZ = 0; intZ < 9; intZ++)
				{
					intIndex = (intX * 9 + intY) * 9 + intZ;
					intState = objState.arrCells[intIndex];
					if (intState <= 2)
					{
						objContext_a.fillStyle = arrColours[intState];
						objContext_a.fillRect(intLeft + intZ * intCell, intUp + intY * intCell, intCell - 1, intCell - 1);
					}
					else if (intState === m_intUnknown && present(intX, intY, intZ))
					{
						// still all three at once
						objContext_a.fillStyle = '#566377';
						objContext_a.fillRect(intLeft + intZ * intCell, intUp + intY * intCell, intCell - 1, intCell - 1);
					}
					else if (intState === m_intUnneeded)
					{
						objContext_a.fillStyle = arrWhy[objState.arrWhy[intIndex]];
						objContext_a.fillRect(intLeft + intZ * intCell + Math.floor(intCell / 3), intUp + intY * intCell + Math.floor(intCell / 3), Math.max(1, Math.ceil(intCell / 3)), Math.max(1, Math.ceil(intCell / 3)));
					}
					if (intIndex === objState.intCell)
					{
						objContext_a.strokeStyle = '#ffe36b';
						objContext_a.lineWidth = 2;
						objContext_a.strokeRect(intLeft + intZ * intCell, intUp + intY * intCell, intCell - 1, intCell - 1);
					}
				}
				if (objRow.blnClosed)
				{
					// the row's own value at its end: full height when exact, half when only "at least"
					objContext_a.fillStyle = arrColours[objRow.intValue];
					objContext_a.fillRect(intLeft + 9 * intCell + Math.floor(intCell / 2), intUp + intY * intCell + (objRow.blnExact ? 0 : Math.floor(intCell / 2)), intCell - 1, objRow.blnExact ? (intCell - 1) : Math.max(1, Math.floor(intCell / 2) - 1));
					if (objPlane.intWitness === intY)
					{
						// the cause: the reply that holds this plane where it is, and my answer to it
						objContext_a.strokeStyle = '#ffffff';
						objContext_a.lineWidth = 1;
						objContext_a.strokeRect(intLeft - 1.5, intUp + intY * intCell - 1.5, 9 * intCell + 2, intCell + 2);
						if (objRow.intWitness >= 0)
						{
							objContext_a.lineWidth = 2;
							objContext_a.strokeRect(intLeft + objRow.intWitness * intCell, intUp + intY * intCell, intCell - 1, intCell - 1);
						}
						objContext_a.fillStyle = '#c9d2de';
						objContext_a.fillText(objState.arrY[intX][intY].strText + ((objRow.intWitness >= 0) ? (' > ' + objState.arrZ[intX][intY][objRow.intWitness].strText) : ''), intLeft + 11 * intCell, intUp + intY * intCell + Math.floor(intCell / 2));
					}
				}
			}
		}
		objContext_a.lineWidth = 1;
	};

	// each plane and its cause as a table, the count of the predictions checked, and what the picture's marks mean
	this.html = function()
	{
		var objState = m_objState;
		var strHtml = '<table class="gsTable"><tr><th class="gsCell">my move</th><th class="gsCell">settled as</th><th class="gsCell">held there by</th><th class="gsCell">my answer</th></tr>';
		var intX;
		var objPlane;
		var objRow;

		for (intX = 0; intX < objState.arrX.length; intX++)
		{
			objPlane = objState.arrPlanes[intX];
			strHtml += '<tr><td class="gsCell">' + objState.arrX[intX].strText + ((objState.blnDone && intX === objState.intBest) ? ' *' : '') + '</td>';
			if (!objPlane.blnClosed)
			{
				strHtml += '<td class="gsCell">' + (objPlane.blnOpen ? 'unknown, ' + m_arrNames[objPlane.intHigh] + ' at best' : (objState.blnDone ? 'never needed' : 'unknown')) + '</td><td class="gsCell"></td><td class="gsCell"></td>';
			}
			else
			{
				strHtml += '<td class="gsCell">' + (objPlane.blnExact ? m_arrNames[objPlane.intValue] : ('dropped: ' + m_arrNames[objPlane.intValue] + ' at best')) + '</td>';
				if (objPlane.intWitness >= 0)
				{
					objRow = objPlane.arrRows[objPlane.intWitness];
					strHtml += '<td class="gsCell">' + objState.arrY[intX][objPlane.intWitness].strText + '</td><td class="gsCell">' + ((objRow.intWitness >= 0) ? objState.arrZ[intX][objPlane.intWitness][objRow.intWitness].strText : 'none') + '</td>';
				}
				else
				{
					strHtml += '<td class="gsCell">' + (objPlane.strNote || 'no reply holds it lower') + '</td><td class="gsCell"></td>';
				}
			}
			strHtml += '</tr>';
		}
		strHtml += '</table>';
		strHtml += '<div class="gsLevelLine">measured ' + objState.intMeasured + ' of ' + objState.intPossible + ' cells; never needed: ' + objState.arrUnneeded[1] + ' by a row, ' + objState.arrUnneeded[2] + ' by a plane, ' + objState.arrUnneeded[3] + ' by the cuboid; ' + objState.intNodes + ' nodes</div>';
		strHtml += '<div class="gsLevelLine">predictions checked ' + m_objTally.intChecked + ': the reply was one of the 9 in ' + m_objTally.intCovered + ', the one named in ' + m_objTally.intExpected + '; held ' + m_objTally.intHeld + ', better ' + m_objTally.intBetter + ', worse ' + m_objTally.intWorse + '</div>';
		strHtml += '<div class="gsLevelLine">Picture: one block is one of my moves; in it a line is one reply, its 9 squares my answers. Light grey: unknown. Red, olive, green: measured as loses, even, wins. Small dark dot: never needed (lighter: its row settled; darker: its plane; darkest: the cuboid). The square after a line: the line\'s value (half height: at least that). White frame: the reply that holds the block where it is, and my answer to it. Yellow frame: the cell just measured.</div>';

		return strHtml;
	};

	this.lines = function()
	{
		var arrResult = m_objState.arrLines;

		m_objState.arrLines = [];

		return arrResult;
	};

	// the move, and as a number the place I stand now moved one margin up or down by the trit
	this.result = function()
	{
		return { intMove: m_objState.intMove, intScore: m_objState.intBase + (m_objState.intValue - 1) * m_objState.intMargin, intNodes: m_intNodes, intReach: m_objState.intRound * 3 };
	};

	// { intMargin: 60, intPly, intRounds: 1, numTime }. intPlies is not used: a round is the cuboid's three
	// levels, and each round after the first puts a whole cuboid under every cell (3 more moves deep).
	// intRounds is how many rounds to do; with numTime (milliseconds of work) it does round after round
	// until the time is used and answers with the last round it finished.
	this.start = function(objOptions_a)
	{
		var objOptions = objOptions_a || {};
		var intBase;
		var objPrediction = m_arrPredictions[m_objChess.side()];
		var arrLines = [];

		m_intNodes = 0;
		m_intTick = 0;
		m_numUsed = 0;
		m_blnStop = false;
		m_objDone = null;
		m_objRun = { numTime: objOptions.numTime, intRounds: (objOptions.numTime !== undefined) ? 6 : ((objOptions.intRounds === undefined) ? 1 : objOptions.intRounds), intMargin: (objOptions.intMargin === undefined) ? 60 : objOptions.intMargin, intPly: (objOptions.intPly === undefined) ? -1 : objOptions.intPly };
		intBase = quiet(-m_intInfinity, m_intInfinity, 0, m_intQuietDepth);
		if (objPrediction !== null)
		{
			if (objOptions.intPly !== undefined && objOptions.intPly === objPrediction.intPly + 2)
			{
				arrLines.push(checkPrediction(objPrediction, intBase));
			}
			m_arrPredictions[m_objChess.side()] = null;
		}
		fresh(1, intBase, arrLines);

		return this;
	};

	this.state = function()
	{
		return m_objState;
	};

	this.step = function(numMilliseconds_a)
	{
		var numStart = new Date().getTime();
		var blnGo = !m_objState.blnDone;
		var blnDone = m_objState.blnDone;
		var objLast;

		m_numStepStart = numStart;
		while (blnGo)
		{
			unit();
			if (m_blnStop)
			{
				// out of time part way through a round: the round before stands
				objLast = m_objState;
				m_objState = m_objDone;
				m_objState.arrLines = objLast.arrLines;
				m_objState.arrLines.push('  round ' + objLast.intRound + ': out of time after ' + objLast.intMeasured + ' cells');
				m_objState.intNodes = m_intNodes;
				blnDone = true;
				blnGo = false;
			}
			else if (m_objState.blnDone)
			{
				if (m_objState.intRound < m_objRun.intRounds && m_objState.intMove >= 0 && (m_objRun.numTime === undefined || (m_numUsed + new Date().getTime() - numStart) < m_objRun.numTime))
				{
					// time or rounds left: the same again with a cuboid under every cell
					m_objDone = m_objState;
					fresh(m_objDone.intRound + 1, m_objDone.intBase, m_objDone.arrLines);
				}
				else
				{
					blnDone = true;
					blnGo = false;
				}
			}
			else if (numMilliseconds_a !== undefined && (numMilliseconds_a <= 1 || (new Date().getTime() - numStart) >= numMilliseconds_a))
			{
				// a slice of a millisecond or less is one unit, so the slowest pace shows each cell as it is measured
				blnGo = false;
			}
		}
		m_numUsed += new Date().getTime() - numStart;

		return blnDone;
	};

	// the count of the predictions checked so far: { intChecked, intCovered, intExpected, intHeld, intBetter, intWorse }
	this.tally = function()
	{
		return m_objTally;
	};
}

jchessMethodRegister({
	strName: 'collapse',
	strTitle: 'nonoid collapse',
	strNote: 'The 9 x 9 x 9 cuboid starts unknown and is measured a cell at a time; each measurement settles what it can, with its cause kept, and the rest is never measured.',
	create: function(objChess_a) { return new JChessCollapse(objChess_a); }
});
