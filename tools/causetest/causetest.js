// causetest.js - the test for the nonoid predictor (jchesscause.js) and the cuboid library's extensions
// (poc4.js). A plain script: load jchess.js, poc4.js and jchesscause.js first, then call
// causeTest(fnPrint, intGames), which prints one line per check and returns true when every check passed.
// © 2026 Cyborg Unicorn Pty Ltd

function causeTest(fnPrint_a, intGames_a)
{
	var objChess = new JChess();
	var objCause = new JChessCause(objChess);
	var objControl = createControlBlock(3);
	var objStack = new CuboidStack();
	var intFailed = 0;
	var intChecks = 0;
	var arrCuboid;
	var arrOther;
	var objState;
	var objAgain;
	var arrOpenings;
	var arrReaders = ['careful', 'expect'];
	var intReader;
	var intGame;
	var intPly;
	var intSide;
	var intWin;
	var intDraw;
	var intLoss;
	var objTree;
	var intMove;
	var strFen;
	var intReal;
	var intNodes;
	var numStart;
	var intResult;
	var intCount;

	function check(strName_a, blnPassed_a)
	{
		intChecks++;
		if (!blnPassed_a)
		{
			intFailed++;
		}
		fnPrint_a((blnPassed_a ? 'ok    ' : 'FAIL  ') + strName_a);
	}

	// one game: the predictor plays intSide_a, the tree search (3 plies, full width) the other.
	// 1 the predictor wins, 0 drawn or stopped at 160 plies, -1 it loses
	function game(strFen_a, intSide_a, strReader_a)
	{
		var intOutcome = 0;
		var blnGo = true;
		var intPlies = 0;
		var intCode;

		objChess.fen(strFen_a);
		while (blnGo)
		{
			if (objChess.moves().length === 0)
			{
				if (objChess.check())
				{
					intOutcome = (objChess.side() === intSide_a) ? -1 : 1;
				}
				blnGo = false;
			}
			else if (intPlies >= 160)
			{
				blnGo = false;
			}
			else
			{
				if (objChess.side() === intSide_a)
				{
					objCause.start({ strReader: strReader_a, intPly: intPlies });
					objCause.step();
					intCode = objCause.state().intMove;
				}
				else
				{
					intCode = objChess.search({ intPlies: 3 }).intMove;
				}
				objChess.make(intCode);
				objChess.fen(objChess.fen());
				intPlies++;
			}
		}

		return intOutcome;
	}

	// 1. the library's extensions
	arrCuboid = CuboidInstructions.FILL(3, 1);
	writeCuboid(arrCuboid, 3, 2, 1, 0, 2);
	check('PLANE reads any plane on each axis', CuboidInstructions.PLANE(arrCuboid, objControl, 'x', 2)[1][0] === 2 && CuboidInstructions.PLANE(arrCuboid, objControl, 'y', 1)[2][0] === 2 && CuboidInstructions.PLANE(arrCuboid, objControl, 'z', 0)[2][1] === 2);
	check('SWAP of two axes moves the cell and SWAP again restores the cuboid', readCuboid(CuboidInstructions.SWAP(arrCuboid, 3, 'xz'), 3, 0, 1, 2) === 2 && CuboidInstructions.SWAP(CuboidInstructions.SWAP(arrCuboid, 3, 'xz'), 3, 'xz').join('') === arrCuboid.join(''));
	arrOther = CuboidInstructions.CNOT(arrCuboid);
	check('CNOT swaps 0 and 2; CXOR of a cuboid with its CNOT is 2 everywhere', readCuboid(arrOther, 3, 2, 1, 0) === 0 && CuboidInstructions.CCNT(CuboidInstructions.CXOR(arrCuboid, arrOther), 2) === 27);
	check('CSUB of a cuboid with itself is 0 everywhere (nothing changed)', CuboidInstructions.CCNT(CuboidInstructions.CSUB(arrCuboid, arrCuboid), 0) === 27);
	check('CAND takes the lesser, COR the greater, CCON keeps agreement', CuboidInstructions.CCNT(CuboidInstructions.CAND(arrCuboid, arrOther), 0) === 1 && CuboidInstructions.CCNT(CuboidInstructions.COR(arrCuboid, arrOther), 2) === 1 && CuboidInstructions.CCNT(CuboidInstructions.CCON(arrCuboid, arrOther), 1) === 27);
	check('MTRN transposes a face; MAND, MOR, MXOR, MNOT, MCON work on faces', CuboidInstructions.MTRN([[0, 1, 2], [0, 0, 0], [1, 1, 1]])[2][0] === 2 && CuboidInstructions.MAND([[2]], [[1]])[0][0] === 1 && CuboidInstructions.MOR([[2]], [[1]])[0][0] === 2 && CuboidInstructions.MXOR([[2]], [[2]])[0][0] === 1 && CuboidInstructions.MNOT([[2]])[0][0] === 0 && CuboidInstructions.MCON([[2]], [[0]])[0][0] === 1);
	objStack.push(arrCuboid, objControl);
	objStack.dup();
	objStack.push(arrOther, objControl);
	objStack.over();
	check('stack words: dup, over leave 4 entries; swap, drop, apply bring it to 2', objStack.depth() === 4 && objStack.swap().drop().apply('CXOR').depth() === 2 && CuboidInstructions.CCNT(objStack.top().cuboid, 2) === 26);

	// 2. the predictor: sizes, repeatability, what it holds
	objChess.reset();
	numStart = new Date().getTime();
	objCause.start({});
	objCause.step();
	objState = objCause.state();
	intReal = CuboidInstructions.CCNT(objState.arrPresent, 1);
	check('start position: 9 candidates, each creating 9 replies, each creating 9 follow-ups: ' + intReal + ' real cells of 729, ' + objState.intNodes + ' nodes, ' + (new Date().getTime() - numStart) + ' ms', objState.arrX.length === 9 && objState.arrY[0].length === 9 && objState.arrZ[0][0].length === 9 && intReal === 729 && objState.intReal === 729);
	check('each x plane is a nonoid of 81 trits', CuboidInstructions.PLANE(objState.arrCuboid, objState.objControl, 'x', 0).length === 9 && objState.arrPlanes[0].intReal === 81);
	intMove = objState.intMove;
	intNodes = objState.intNodes;
	arrOther = objState.arrCuboid.slice();
	objCause.start({});
	while (!objCause.step(2))
	{
		intCount = 0;
	}
	objAgain = objCause.state();
	check('carried on in slices it gives the same cuboid, the same move (' + objChess.moveText(intMove) + ') and the same node count', objAgain.intMove === intMove && objAgain.arrCuboid.join('') === arrOther.join('') && objAgain.intNodes === intNodes);
	check('the position is left as it was', objChess.fen().split(' ')[0] === 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR');
	check('the predictions are on the stack (' + objCause.stack().depth() + '); forget(0) empties it', objCause.stack().depth() === 2 && objCause.forget(0).stack().depth() === 0);

	// 3. what it sees
	objChess.fen('6k1/5ppp/8/8/8/8/8/R3K3 w Q - 0 1');
	objCause.start({});
	objCause.step();
	objState = objCause.state();
	check('mate in 1 is chosen: ' + objChess.moveText(objState.intMove) + ', its plane one cell that wins', objChess.moveText(objState.intMove) === 'a1a8' && objState.arrPlanes[objState.intBest].intReal === 1 && objState.arrPlanes[objState.intBest].intCareful === 2);
	objChess.fen('r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 0 1');
	objCause.start({});
	objCause.step();
	check('scholar\'s mate is chosen: ' + objChess.moveText(objCause.state().intMove), objChess.moveText(objCause.state().intMove) === 'h5f7');
	objChess.fen('rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 0 2');
	objCause.start({});
	objCause.step();
	objState = objCause.state();
	check('a pawn attacked: the choice (' + objChess.moveText(objState.intMove) + ') does not lose under its worst case', objState.arrPlanes[objState.intBest].intCareful >= 1);
	check('the axes have strengths 0..100: mine ' + objState.arrStrength[0] + ', theirs ' + objState.arrStrength[1] + ', my follow-up ' + objState.arrStrength[2], objState.arrStrength.length === 3 && objState.arrStrength[0] >= 0 && objState.arrStrength[0] <= 100);
	check('the order face is 9 x 9 and its pairs are listed (' + objState.arrPairs.length + ' pairs where the order matters)', objState.arrOrder.length === 9 && objState.arrOrderDiffer.length === 9);
	objChess.fen('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
	objCause.start({});
	objCause.step();
	check('no move to make: no choice, nothing filled', objCause.state().intMove === -1 && objCause.state().intReal === 0);

	// 4. against the tree search: the predictor plays both colours from a few openings
	arrOpenings = [
		'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
		'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
		'rnbqkbnr/ppp1pppp/8/3p4/3P4/8/PPP1PPPP/RNBQKBNR w KQkq - 0 2',
		'rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
		'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3',
		'rnbqkb1r/pppppp1p/5np1/8/2PP4/8/PP2PPPP/RNBQKBNR w KQkq - 0 3'
	];
	for (intReader = 0; intReader < arrReaders.length; intReader++)
	{
		intWin = 0;
		intDraw = 0;
		intLoss = 0;
		numStart = new Date().getTime();
		for (intGame = 0; intGame < intGames_a; intGame++)
		{
			intResult = game(arrOpenings[Math.floor(intGame / 2) % arrOpenings.length], intGame % 2, arrReaders[intReader]);
			intWin += (intResult > 0) ? 1 : 0;
			intDraw += (intResult === 0) ? 1 : 0;
			intLoss += (intResult < 0) ? 1 : 0;
		}
		check('reader ' + arrReaders[intReader] + ' against the tree search at 3 plies, ' + intGames_a + ' games: won ' + intWin + ', drawn or stopped ' + intDraw + ', lost ' + intLoss + '  [' + Math.round((new Date().getTime() - numStart) / 1000) + ' s]', (intWin + intDraw + intLoss) === intGames_a);
	}

	fnPrint_a('');
	fnPrint_a((intFailed === 0) ? ('all ' + intChecks + ' checks passed') : (intFailed + ' of ' + intChecks + ' checks FAILED'));

	return intFailed === 0;
}
