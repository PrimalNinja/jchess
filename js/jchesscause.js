// jchesscause.js - JChessCause: the nonoid predictor. It fills a 9 x 9 x 9 cuboid of trits with what
// happens along 729 lines of play and reads it from its faces, where the tree search folds one number up.
//   x  my move: 9 candidates
//   y  their reply: each candidate creates 9
//   z  my follow-up: each reply creates 9
// Each x plane is one nonoid: 81 trits, the replies down and the follow-ups across. A cell is 0 loses,
// 1 even, 2 wins for the side predicting, against where the game stands now.
// Needs jchess.js and poc4.js (the cuboid library) loaded first.
// © 2026 Cyborg Unicorn Pty Ltd

function JChessCause(objChess_a)
{
	var m_objChess = objChess_a;
	var m_intSize = 9;
	var m_intMate = 100000;
	var m_objState = null;
	var m_objStack = new CuboidStack();		// every prediction made, newest on top

	// the three axes compared: how far apart the planes of each axis are, as a percentage. An axis whose
	// planes all read the same has no effect on the outcome; the further apart, the more that choice causes.
	function axisStrengths()
	{
		var arrAxes = ['x', 'y', 'z'];
		var arrResult = [];
		var intAxis;
		var intPlane;
		var intCount;
		var numMean;
		var numLow;
		var numHigh;
		var blnAny;

		for (intAxis = 0; intAxis < 3; intAxis++)
		{
			blnAny = false;
			numLow = 0;
			numHigh = 0;
			for (intPlane = 0; intPlane < m_intSize; intPlane++)
			{
				intCount = CuboidInstructions.FSUM(CuboidInstructions.PLANE(m_objState.arrPresent, m_objState.objControl, arrAxes[intAxis], intPlane));
				if (intCount > 0)
				{
					numMean = (CuboidInstructions.FSUM(CuboidInstructions.PLANE(m_objState.arrCuboid, m_objState.objControl, arrAxes[intAxis], intPlane)) - m_intSize * m_intSize) / intCount;
					if (!blnAny || numMean < numLow)
					{
						numLow = numMean;
					}
					if (!blnAny || numMean > numHigh)
					{
						numHigh = numMean;
					}
					blnAny = true;
				}
			}
			arrResult.push(Math.round((numHigh - numLow) * 50));
		}

		return arrResult;
	}

	// set one cell: the trit into the cuboid, its presence, and the score it came from
	function cell(intX_a, intY_a, intZ_a, intScore_a)
	{
		writeCuboid(m_objState.arrCuboid, m_intSize, intX_a, intY_a, intZ_a, trit(intScore_a) + 1);
		writeCuboid(m_objState.arrPresent, m_intSize, intX_a, intY_a, intZ_a, 1);
		m_objState.arrRaw[getIndex(m_intSize, intX_a, intY_a, intZ_a)] = intScore_a;
		m_objState.intReal++;
	}

	// one row of a plane: my candidate, their reply, and the 9 follow-ups it creates
	function fillRow(intX_a, intY_a)
	{
		var arrAddress = [m_objState.arrX[intX_a].intCode, m_objState.arrY[intX_a][intY_a].intCode];
		var arrZ = rank(arrAddress, m_intSize);
		var intZ;

		m_objState.arrZ[intX_a][intY_a] = arrZ;
		if (arrZ.length === 0)
		{
			// no move for me there: mated or stalemated. The row is that one outcome.
			cell(intX_a, intY_a, 0, m_objChess.scoreAt(arrAddress, 1));
			m_objState.arrAddress = arrAddress;
		}
		for (intZ = 0; intZ < arrZ.length; intZ++)
		{
			cell(intX_a, intY_a, intZ, -m_objChess.scoreAt(arrAddress.concat([arrZ[intZ].intCode]), m_objState.intLeafPlies));
			m_objState.arrAddress = arrAddress.concat([arrZ[intZ].intCode]);
		}
	}

	// does the order of my two moves matter? A 9 x 9 face: row a, column b is "a now, b next" against
	// their best reply to a. Its transpose is "b now, a next". Where the two differ, the order is a cause.
	function orderRow(intA_a)
	{
		var arrLegal;
		var intB;
		var intMove;
		var blnLegal;
		var arrAddress;

		if (m_objState.arrY[intA_a].length > 0)
		{
			arrAddress = [m_objState.arrX[intA_a].intCode, m_objState.arrY[intA_a][0].intCode];
			arrLegal = m_objChess.movesAt(arrAddress);
			for (intB = 0; intB < m_objState.arrX.length; intB++)
			{
				blnLegal = false;
				if (intB !== intA_a)
				{
					for (intMove = 0; intMove < arrLegal.length; intMove++)
					{
						if (arrLegal[intMove] === m_objState.arrX[intB].intCode)
						{
							blnLegal = true;
						}
					}
				}
				if (blnLegal)
				{
					m_objState.arrOrder[intA_a][intB] = trit(-m_objChess.scoreAt(arrAddress.concat([m_objState.arrX[intB].intCode]), m_objState.intLeafPlies)) + 1;
					m_objState.arrOrderPresent[intA_a][intB] = 1;
				}
			}
		}
	}

	// the legal moves at an address, best first for the side moving there, cut to intKeep_a.
	// A move is ranked by what stands after the best immediate answer to it.
	function rank(arrAddress_a, intKeep_a)
	{
		var arrCodes = m_objChess.movesAt(arrAddress_a);
		var arrResult = [];
		var arrText;
		var intMove;

		for (intMove = 0; intMove < arrCodes.length; intMove++)
		{
			arrResult.push({ intCode: arrCodes[intMove], strText: '', intValue: -m_objChess.scoreAt(arrAddress_a.concat([arrCodes[intMove]]), 1), intIndex: intMove });
		}
		arrResult.sort(function(objA_a, objB_a)
		{
			return (objB_a.intValue !== objA_a.intValue) ? (objB_a.intValue - objA_a.intValue) : (objA_a.intIndex - objB_a.intIndex);
		});
		if (arrResult.length > intKeep_a)
		{
			arrResult.length = intKeep_a;
		}
		for (intMove = 0; intMove < arrResult.length; intMove++)
		{
			arrText = m_objChess.lineText(arrAddress_a.concat([arrResult[intMove].intCode]));
			arrResult[intMove].strText = arrText[arrText.length - 1];
		}

		return arrResult;
	}

	// read the cuboid from its faces: each x plane as a prediction for that candidate, the choice, the
	// line expected, the strength of each axis as a cause, and the pairs of moves whose order matters
	function reads()
	{
		var objState = m_objState;
		var intX;
		var intY;
		var intZ;
		var arrPlane;
		var arrPresent;
		var intRowBest;
		var intRowRaw;
		var intRowZ;
		var intValue;
		var intRaw;
		var objPlane;
		var objBest = null;
		var arrTransposed;
		var arrBoth;
		var arrDiffer;
		var intA;
		var intB;

		objState.arrPlanes = [];
		for (intX = 0; intX < objState.arrX.length; intX++)
		{
			arrPlane = CuboidInstructions.PLANE(objState.arrCuboid, objState.objControl, 'x', intX);
			arrPresent = CuboidInstructions.PLANE(objState.arrPresent, objState.objControl, 'x', intX);
			objPlane = {
				intReal: CuboidInstructions.FSUM(arrPresent),
				intWins: 0,
				intLosses: 0,
				intSum: CuboidInstructions.FSUM(arrPlane) - m_intSize * m_intSize,		// wins less losses: a ghost cell holds 1 and adds nothing
				numExpect: 0,
				intCareful: 2,			// the worst row for me, each row taken at its best cell: 0 loses, 1 even, 2 wins
				intCarefulRaw: m_intMate,
				intReply: -1,			// the row that gives it: the reply to expect
				intFollow: -1			// and my best cell in that row
			};
			for (intY = 0; intY < m_intSize; intY++)
			{
				intRowBest = -1;
				intRowRaw = -m_intMate * 2;
				intRowZ = -1;
				for (intZ = 0; intZ < m_intSize; intZ++)
				{
					if (arrPresent[intY][intZ] === 1)
					{
						intValue = arrPlane[intY][intZ];
						intRaw = objState.arrRaw[getIndex(m_intSize, intX, intY, intZ)];
						objPlane.intWins += (intValue === 2) ? 1 : 0;
						objPlane.intLosses += (intValue === 0) ? 1 : 0;
						if (intValue > intRowBest || (intValue === intRowBest && intRaw > intRowRaw))
						{
							intRowBest = intValue;
							intRowRaw = intRaw;
							intRowZ = intZ;
						}
					}
				}
				if (intRowZ >= 0)
				{
					if (intRowBest < objPlane.intCareful || (intRowBest === objPlane.intCareful && intRowRaw < objPlane.intCarefulRaw))
					{
						objPlane.intCareful = intRowBest;
						objPlane.intCarefulRaw = intRowRaw;
						objPlane.intReply = intY;
						objPlane.intFollow = intRowZ;
					}
				}
			}
			if (objPlane.intReply < 0)
			{
				objPlane.intCareful = 1;
				objPlane.intCarefulRaw = objState.intBaseline;
			}
			objPlane.numExpect = (objPlane.intReal > 0) ? (objPlane.intSum / objPlane.intReal) : 0;
			objState.arrPlanes.push(objPlane);

			// the choice: the best worst case first; then, by the reader, the outlook over the whole plane
			// or the score under the worst case
			if (objBest === null)
			{
				objBest = objPlane;
				objState.intBest = intX;
			}
			else if (objPlane.intCareful !== objBest.intCareful)
			{
				if (objPlane.intCareful > objBest.intCareful)
				{
					objBest = objPlane;
					objState.intBest = intX;
				}
			}
			else if (objState.strReader === 'expect' && Math.abs(objPlane.numExpect - objBest.numExpect) > 0.0001)
			{
				if (objPlane.numExpect > objBest.numExpect)
				{
					objBest = objPlane;
					objState.intBest = intX;
				}
			}
			else if (objPlane.intCarefulRaw > objBest.intCarefulRaw)
			{
				objBest = objPlane;
				objState.intBest = intX;
			}
		}
		objState.intMove = (objState.intBest >= 0) ? objState.arrX[objState.intBest].intCode : -1;
		objState.arrStrength = axisStrengths();

		// the order face against its transpose
		arrTransposed = CuboidInstructions.MTRN(objState.arrOrder);
		arrBoth = CuboidInstructions.MAND(objState.arrOrderPresent, CuboidInstructions.MTRN(objState.arrOrderPresent));
		arrDiffer = CuboidInstructions.MSUB(objState.arrOrder, arrTransposed);
		objState.arrOrderDiffer = arrDiffer;
		objState.arrOrderBoth = arrBoth;
		objState.arrPairs = [];
		for (intA = 0; intA < m_intSize; intA++)
		{
			for (intB = intA + 1; intB < m_intSize; intB++)
			{
				if (arrBoth[intA][intB] === 1 && arrDiffer[intA][intB] !== 0)
				{
					objState.arrPairs.push({ intA: intA, intB: intB, intAB: objState.arrOrder[intA][intB], intBA: objState.arrOrder[intB][intA] });
				}
			}
		}
	}

	// a score against where the game stands now, as a trit: -1 loses, 0 even, +1 wins
	function trit(intScore_a)
	{
		var intDelta = intScore_a - m_objState.intBaseline;

		return (intDelta > m_objState.intMargin) ? 1 : ((intDelta < -m_objState.intMargin) ? -1 : 0);
	}

	// one unit of work: the candidates, or one candidate's replies, or one row of cells, or one row of
	// the order face, or the reads
	function unit()
	{
		var objState = m_objState;
		var intX;
		var intY;
		var intScore;

		if (objState.intPhase === 0)
		{
			objState.intBaseline = m_objChess.scoreAt([], 0);
			objState.arrX = rank([], m_intSize);
			for (intX = 0; intX < m_intSize; intX++)
			{
				objState.arrY.push([]);
				objState.arrZ.push([]);
			}
			objState.intPhase = (objState.arrX.length > 0) ? 1 : 5;
		}
		else if (objState.intPhase === 1)
		{
			intX = objState.intNext;
			objState.arrY[intX] = rank([objState.arrX[intX].intCode], m_intSize);
			if (objState.arrY[intX].length === 0)
			{
				// no reply to it: mate or stalemate. The plane is that one outcome.
				intScore = -m_objChess.scoreAt([objState.arrX[intX].intCode], 1);
				cell(intX, 0, 0, intScore);
			}
			objState.intNext++;
			if (objState.intNext >= objState.arrX.length)
			{
				objState.intPhase = 2;
				objState.intNext = 0;
			}
		}
		else if (objState.intPhase === 2)
		{
			intX = Math.floor(objState.intNext / m_intSize);
			intY = objState.intNext % m_intSize;
			if (intX < objState.arrX.length && intY < objState.arrY[intX].length)
			{
				fillRow(intX, intY);
			}
			objState.intNext++;
			objState.intRows = objState.intNext;
			if (objState.intNext >= m_intSize * m_intSize)
			{
				objState.intPhase = 3;
				objState.intNext = 0;
			}
		}
		else if (objState.intPhase === 3)
		{
			if (objState.intNext < objState.arrX.length)
			{
				orderRow(objState.intNext);
			}
			objState.intNext++;
			if (objState.intNext >= m_intSize)
			{
				objState.intPhase = 4;
			}
		}
		else if (objState.intPhase === 4)
		{
			reads();
			objState.objControl.prediction = { intPly: objState.intPly, intMove: objState.intMove };
			m_objStack.push(objState.arrCuboid, objState.objControl);
			objState.intPhase = 5;
		}
	}

	// drop the predictions made at or after a ply (moves were taken back)
	this.forget = function(intPly_a)
	{
		while (m_objStack.depth() > 0 && m_objStack.top().controlBlock.prediction.intPly >= intPly_a)
		{
			m_objStack.drop();
		}

		return this;
	};

	// the stack of predictions made: entries are { cuboid, controlBlock }, newest on top
	this.stack = function()
	{
		return m_objStack;
	};

	// a prediction held open, for step(). The position must not be changed until it is done.
	//   { intLeafPlies: 2, intMargin: 60, strReader: 'careful', intPly: 0 }
	// intLeafPlies is how far the tree search looks under each cell; intMargin is how far (in hundredths of
	// a pawn) a line must move from where the game stands to count as won or lost; strReader 'careful'
	// chooses by the worst case, 'expect' by the worst case and then the outlook over the whole plane.
	this.start = function(objOptions_a)
	{
		var objOptions = objOptions_a || {};
		var arrOrder = [];
		var arrOrderPresent = [];
		var intRow;
		var intColumn;

		for (intRow = 0; intRow < m_intSize; intRow++)
		{
			arrOrder.push([]);
			arrOrderPresent.push([]);
			for (intColumn = 0; intColumn < m_intSize; intColumn++)
			{
				arrOrder[intRow].push(1);
				arrOrderPresent[intRow].push(0);
			}
		}
		m_objChess.nodes();
		m_objState = {
			intLeafPlies: (objOptions.intLeafPlies === undefined) ? 2 : objOptions.intLeafPlies,
			intMargin: (objOptions.intMargin === undefined) ? 60 : objOptions.intMargin,
			strReader: (objOptions.strReader === undefined) ? 'careful' : objOptions.strReader,
			intPly: (objOptions.intPly === undefined) ? 0 : objOptions.intPly,
			intPhase: 0,		// 0 candidates, 1 replies, 2 cells, 3 the order face, 4 the reads, 5 done
			intNext: 0,
			intRows: 0,
			intReal: 0,
			intBaseline: 0,
			intNodes: 0,
			objControl: createControlBlock(m_intSize),
			arrCuboid: CuboidInstructions.FILL(m_intSize, 1),		// a ghost cell holds 1 (even) and is absent from arrPresent
			arrPresent: CuboidInstructions.FILL(m_intSize, 0),
			arrRaw: new Int32Array(m_intSize * m_intSize * m_intSize),
			arrX: [],
			arrY: [],
			arrZ: [],
			arrAddress: null,
			arrOrder: arrOrder,
			arrOrderPresent: arrOrderPresent,
			arrOrderDiffer: null,
			arrOrderBoth: null,
			arrPairs: [],
			arrPlanes: [],
			arrStrength: [0, 0, 0],
			intBest: -1,
			intMove: -1
		};

		return m_objState;
	};

	// the prediction as it stands
	this.state = function()
	{
		return m_objState;
	};

	// carry the prediction on for about numMilliseconds_a (to the end when left out); true when it is done
	this.step = function(numMilliseconds_a)
	{
		var numStart = new Date().getTime();
		var blnGo = (m_objState.intPhase !== 5);

		while (blnGo)
		{
			unit();
			if (m_objState.intPhase === 5)
			{
				blnGo = false;
			}
			else if (numMilliseconds_a !== undefined && (new Date().getTime() - numStart) >= numMilliseconds_a)
			{
				blnGo = false;
			}
		}
		m_objState.intNodes += m_objChess.nodes();

		return m_objState.intPhase === 5;
	};
}
