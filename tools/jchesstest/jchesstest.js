// jchesstest.js - the regression test for jchess.js. A plain script: load jchess.js first, then call
// jchessTest(fnPrint), which prints one line per check and returns true when every check passed.
// © 2026 Cyborg Unicorn Pty Ltd

function jchessTest(fnPrint_a)
{
	var objChess = new JChess();
	var intFailed = 0;
	var intChecks = 0;
	var arrPerft;
	var arrPositions;
	var arrBudgets;
	var intIndex;
	var intPlies;
	var intBudget;
	var intCount;
	var intStart;
	var strLine;
	var strFen;
	var objPlain;
	var objOther;
	var objPlan;
	var objCut;
	var arrMoves;
	var arrAddress;
	var intMove;
	var intBest;
	var intScore;
	var intRun;
	var blnSame;

	function check(strName_a, blnPassed_a)
	{
		intChecks++;
		if (!blnPassed_a)
		{
			intFailed++;
		}
		fnPrint_a((blnPassed_a ? 'ok    ' : 'FAIL  ') + strName_a);
	}

	function now()
	{
		return new Date().getTime();
	}

	// 1. the rules: the number of positions n moves from a position is known exactly
	arrPerft = [
		['start', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', [20, 400, 8902, 197281, 4865609]],
		['castling, pins, en passant', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039, 97862, 4085603]],
		['en passant pins', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812, 43238, 674624]],
		['promotions', 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [6, 264, 9467, 422333]],
		['promotion with check', 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [44, 1486, 62379, 2103487]],
		['middle game', 'r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10', [46, 2079, 89890, 3894594]]
	];
	for (intIndex = 0; intIndex < arrPerft.length; intIndex++)
	{
		objChess.fen(arrPerft[intIndex][1]);
		strLine = '';
		blnSame = true;
		intStart = now();
		for (intPlies = 1; intPlies <= arrPerft[intIndex][2].length; intPlies++)
		{
			intCount = objChess.perft(intPlies);
			strLine += ' ' + intCount;
			if (intCount !== arrPerft[intIndex][2][intPlies - 1])
			{
				blnSame = false;
				strLine += ' (want ' + arrPerft[intIndex][2][intPlies - 1] + ')';
			}
		}
		check('perft ' + arrPerft[intIndex][0] + ':' + strLine + '  [' + (now() - intStart) + ' ms]', blnSame);
	}

	// 2. a position read back is the position set
	for (intIndex = 0; intIndex < arrPerft.length; intIndex++)
	{
		strFen = arrPerft[intIndex][1].split(' ').slice(0, 4).join(' ');
		objChess.fen(arrPerft[intIndex][1]);
		check('fen round trip ' + arrPerft[intIndex][0], objChess.fen().split(' ').slice(0, 4).join(' ') === strFen);
	}

	// 3. make and unmake leave the position as it was
	objChess.fen(arrPerft[1][1]);
	strFen = objChess.fen();
	arrMoves = objChess.moves();
	blnSame = true;
	for (intMove = 0; intMove < arrMoves.length; intMove++)
	{
		objChess.make(arrMoves[intMove]);
		objChess.unmake();
		if (objChess.fen() !== strFen)
		{
			blnSame = false;
		}
	}
	check('make then unmake restores the position (' + arrMoves.length + ' moves)', blnSame);

	// 4. the order nodes are scored in does not matter, and nor does where the tree is split
	arrPositions = [
		['start', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'],
		['castling, pins, en passant', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1'],
		['middle game', 'r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10'],
		['black to move', 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 1']
	];
	arrBudgets = [0, 0.001, 0.05, 64];
	for (intIndex = 0; intIndex < arrPositions.length; intIndex++)
	{
		objChess.fen(arrPositions[intIndex][1]);
		objPlain = objChess.search({ intPlies: 3, numMegabytes: 0 });
		blnSame = true;
		strLine = '';
		for (intBudget = 0; intBudget < arrBudgets.length; intBudget++)
		{
			for (intRun = 0; intRun < 2; intRun++)
			{
				objOther = objChess.search({ intPlies: 3, numMegabytes: arrBudgets[intBudget], blnShuffle: (intRun === 1) });
				if (objOther.intScore !== objPlain.intScore || objOther.intMove !== objPlain.intMove)
				{
					blnSame = false;
				}
			}
			strLine += ' ' + objOther.intHeld;
		}
		check('same answer in any order, split at any level (' + arrPositions[intIndex][0] + ': ' + objPlain.strMove + ' ' + objPlain.intScore + ', levels held' + strLine + ')', blnSame);
	}

	// 5. a node's score is a function of its address: score every child of the root from its address alone
	objChess.fen(arrPositions[2][1]);
	objPlain = objChess.search({ intPlies: 3 });
	arrMoves = objChess.moves();
	intBest = -1000000;
	intMove = -1;
	for (intIndex = arrMoves.length - 1; intIndex >= 0; intIndex--)
	{
		arrAddress = [arrMoves[intIndex]];
		intScore = -objChess.scoreAt(arrAddress, 2);
		if (intScore >= intBest)
		{
			intBest = intScore;
			intMove = arrMoves[intIndex];
		}
	}
	check('scoreAt(address) folded by hand, last child first, gives the search result', intBest === objPlain.intScore && intMove === objPlain.intMove);

	// 6. the guard: levels are sized before they are made, and the search stops holding at the size given
	objChess.reset();
	objPlan = objChess.plan(4);
	check('plan: 20 moves, level 4 estimated at 160000 nodes, 21 bytes each', objPlan.intMoves === 20 && objPlan.arrLevels[4].numEstimate === 160000 && objPlan.arrLevels[4].intBytesPerNode === 21);
	objPlan = objChess.guard(4, 1);
	check('guard(4 plies, 1 MB) stops at level 4', objPlan.intStoppedAt === 4);
	objOther = objChess.search({ intPlies: 4, numMegabytes: 0.01 });
	check('search held ' + objOther.intHeld + ' levels in ' + objOther.numBytes + ' bytes under a 10485 byte limit, stopped at level ' + objOther.intStoppedAt, objOther.numBytes <= 10485 && objOther.intHeld >= 1 && objOther.intStoppedAt === objOther.intHeld + 1);
	objOther = objChess.search({ intPlies: 3, numMegabytes: 64 });
	check('search holds every level when it fits: counts 1 20 400 8902', objOther.intHeld === 3 && objOther.arrCounts.join(' ') === '1 20 400 8902' && objOther.intStoppedAt === -1);

	// 7. mates
	objChess.fen('6k1/5ppp/8/8/8/8/8/R3K3 w Q - 0 1');
	objOther = objChess.search({ intPlies: 2 });
	check('mate in 1 found: ' + objOther.strMove + ' ' + objOther.intScore, objOther.strMove === 'a1a8' && objOther.intScore === 100000 - 1);
	objChess.fen('r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 0 1');
	objOther = objChess.search({ intPlies: 2 });
	check('scholar\'s mate found: ' + objOther.strMove, objOther.strMove === 'h5f7');
	objChess.fen('7k/8/8/8/8/8/R7/1R4K1 w - - 0 1');
	objOther = objChess.search({ intPlies: 4 });
	check('mate in 2 found: ' + objOther.strMove + ' ' + objOther.intScore, objOther.intScore === 100000 - 3);
	objChess.fen('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
	objOther = objChess.search({ intPlies: 2 });
	check('stalemate is no move and a score of 0', objOther.intMove === -1 && objOther.intScore === 0);
	objChess.fen('R5k1/5ppp/8/8/8/8/8/4K3 b - - 0 1');
	objOther = objChess.search({ intPlies: 2 });
	check('mated is no move and a mate score', objOther.intMove === -1 && objOther.intScore === -100000);

	// 8. statuses: a pawn that reaches the far side changes status in its own slot
	objChess.fen('8/P6k/8/8/8/8/8/K7 w - - 0 1');
	intMove = -1;
	for (intIndex = 0; intIndex < 16; intIndex++)
	{
		if (objChess.piece(intIndex).intStatus === g_objJChessStatus.pawn)
		{
			intMove = intIndex;
		}
	}
	objChess.make('a7a8q');
	check('promotion is a status write to the same piece', intMove >= 0 && objChess.piece(intMove).intStatus === g_objJChessStatus.queen);
	objChess.unmake();
	objChess.make('a7a8n');
	check('underpromotion likewise', objChess.piece(intMove).intStatus === g_objJChessStatus.knight);
	objChess.reset();
	objChess.make('e2e4');
	check('a double step is the status pawnJumped, and the fen shows e3', objChess.fen().split(' ')[3] === 'e3');
	objChess.make('a7a6');
	check('the status reverts after the reply', objChess.fen().split(' ')[3] === '-');

	// 9. a table change is a new piece: let the bishop also jump like a knight
	objChess.reset();
	intCount = objChess.moves().length;
	objChess.jump[g_objJChessStatus.bishop] = 3;
	check('table change: bishops that also jump like knights give ' + intCount + ' + 4 moves at the start', objChess.moves().length === intCount + 4);
	check('and the count 2 moves on is still exact for the changed game (perft 2 = ' + objChess.perft(2) + ')', objChess.perft(2) === 576);
	objChess = new JChess();

	// 10. the verdict cut: the same search, with moves the capture nonoid says lose material not looked into
	for (intIndex = 1; intIndex < arrPositions.length; intIndex++)
	{
		objChess.fen(arrPositions[intIndex][1]);
		intStart = now();
		objPlain = objChess.search({ intPlies: 4, numMegabytes: 0 });
		intBudget = now() - intStart;
		intStart = now();
		objCut = objChess.search({ intPlies: 4, numMegabytes: 0, blnCut: true });
		check('verdict cut (' + arrPositions[intIndex][0] + '): full ' + objPlain.strMove + ' ' + objPlain.intScore + ', ' + objPlain.intNodes + ' nodes, ' + intBudget + ' ms; cut ' + objCut.strMove + ' ' + objCut.intScore + ', ' + objCut.intNodes + ' nodes, ' + (now() - intStart) + ' ms', objCut.intNodes < objPlain.intNodes);
	}

	fnPrint_a('');
	fnPrint_a((intFailed === 0) ? ('all ' + intChecks + ' checks passed') : (intFailed + ' of ' + intChecks + ' checks FAILED'));

	return intFailed === 0;
}
