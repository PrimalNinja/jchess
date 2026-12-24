// matchtest.js - the test for the method list and the alpha-beta plugin, and matches between the methods
// without the page. A plain script: load jchess.js, poc4.js, jchesscause.js, jchessmethods.js and the
// plugins first, then call matchTest(fnPrint, intGames, strOnly), which prints one line per check and the
// table of each pair's games, and returns true when every check passed. strOnly, when given, is a method's
// name, or two joined by + (tree+collapse): only the pairs with that method, or that pair, are played.
// numTime, when given, is milliseconds of work a move: every method then goes on until that time is used
// (the depths above do not apply) and the table also shows how far each got on average.
// © 2026 Cyborg Unicorn Pty Ltd

function matchTest(fnPrint_a, intGames_a, strOnly_a, numTime_a)
{
	var objChess = new JChess();
	var objAlphaBeta = new JChessAlphaBeta(objChess);
	var objCollapse = new JChessCollapse(objChess);
	var objWave;
	var objTally;
	var objState;
	var intCell;
	var intCount;
	var intFailed = 0;
	var intChecks = 0;
	var arrPositions;
	var arrOpenings;
	var objPlies = { tree: 3, alphabeta: 4, cause: 3, mate: 4 };
	var objInstances = {};
	var arrNames = [];
	var intIndex;
	var intDepth;
	var intA;
	var intB;
	var intGame;
	var objTree;
	var objResult;
	var blnSame;
	var intTreeNodes;
	var intCutNodes;
	var strLine;
	var arrScore;
	var intOutcome;
	var objWork;
	var numStart;
	var intMove;
	var strFen;

	function check(strName_a, blnPassed_a)
	{
		intChecks++;
		if (!blnPassed_a)
		{
			intFailed++;
		}
		fnPrint_a((blnPassed_a ? 'ok    ' : 'FAIL  ') + strName_a);
	}

	function instance(strName_a)
	{
		if (objInstances[strName_a] === undefined)
		{
			objInstances[strName_a] = jchessMethodFind(strName_a).create(objChess);
		}

		return objInstances[strName_a];
	}

	// one game: 1 white wins, -1 black wins, 0 drawn (stalemate, the position 3 times, or 200 plies)
	function game(strFen_a, strWhite_a, strBlack_a, objWork_a)
	{
		var intOutcome = 0;
		var blnGo = true;
		var intPlies = 0;
		var arrKeys = [];
		var strKey;
		var intCount;
		var intKey;
		var strName;
		var objMethod;
		var objMove;

		objChess.fen(strFen_a);
		while (blnGo)
		{
			strKey = objChess.fen().split(' ').slice(0, 4).join(' ');
			arrKeys.push(strKey);
			intCount = 0;
			for (intKey = 0; intKey < arrKeys.length; intKey++)
			{
				intCount += (arrKeys[intKey] === strKey) ? 1 : 0;
			}
			if (objChess.moves().length === 0)
			{
				if (objChess.check())
				{
					intOutcome = (objChess.side() === 0) ? -1 : 1;
				}
				blnGo = false;
			}
			else if (intCount >= 3 || intPlies >= 200)
			{
				blnGo = false;
			}
			else
			{
				strName = (objChess.side() === 0) ? strWhite_a : strBlack_a;
				objMethod = instance(strName);
				objMethod.start({ intPlies: objPlies[strName] || 3, intPly: intPlies, numTime: numTime_a });
				objMethod.step();
				objMove = objMethod.result();
				objWork_a[strName].intNodes += objMove.intNodes;
				objWork_a[strName].intMoves++;
				objWork_a[strName].intReach += (objMove.intReach === undefined) ? 0 : objMove.intReach;
				objChess.make(objMove.intMove);
				objChess.fen(objChess.fen());
				intPlies++;
			}
		}

		return intOutcome;
	}

	// 1. the list
	for (intIndex = 0; intIndex < g_objJChessMethods.arrMethods.length; intIndex++)
	{
		arrNames.push(g_objJChessMethods.arrMethods[intIndex].strName);
	}
	check('the methods on the list: ' + arrNames.join(', '), jchessMethodFind('tree') !== null && jchessMethodFind('cause') !== null && jchessMethodFind('alphabeta') !== null && jchessMethodFind('collapse') !== null && jchessMethodFind('wave') !== null);
	jchessMethodRegister({ strName: 'first', strTitle: 'first move', create: function(objChess_a)
	{
		return {
			start: function() { return this; },
			step: function() { return true; },
			result: function() { return { intMove: objChess_a.moves()[0], intScore: 0, intNodes: 1 }; }
		};
	} });
	check('a plugin is three members and one call: "first move" registered and found', jchessMethodFind('first') !== null && instance('first').step() === true);
	jchessMethodRegister({ strName: 'first', strTitle: 'first move again', create: jchessMethodFind('first').create });
	check('registering the same name again replaces it', jchessMethodFind('first').strTitle === 'first move again' && g_objJChessMethods.arrMethods.length === arrNames.length + 1);

	// 2. alpha-beta against the full tree: with the captures not played out it must come to the same value
	arrPositions = [
		'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
		'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1',
		'r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10',
		'6k1/5ppp/8/8/8/8/8/R3K3 w Q - 0 1',
		'7k/8/8/8/8/8/R7/1R4K1 w - - 0 1',
		'8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1'
	];
	for (intIndex = 0; intIndex < arrPositions.length; intIndex++)
	{
		blnSame = true;
		strLine = '';
		objChess.fen(arrPositions[intIndex]);
		strFen = objChess.fen();
		for (intDepth = 1; intDepth <= 4; intDepth++)
		{
			objTree = objChess.search({ intPlies: intDepth });
			objAlphaBeta.start({ intPlies: intDepth, blnQuiet: false });
			objAlphaBeta.step();
			objResult = objAlphaBeta.result();
			if (objResult.intScore !== objTree.intScore)
			{
				blnSame = false;
			}
			intTreeNodes = objTree.intNodes;
			intCutNodes = objResult.intNodes;
		}
		check('alpha-beta gives the full tree\'s value at 1 to 4 plies (position ' + (intIndex + 1) + ': ' + objTree.intScore + '; at 4 plies ' + intTreeNodes + ' nodes against ' + intCutNodes + ')', blnSame && objChess.fen() === strFen);
	}
	objChess.reset();
	objAlphaBeta.start({ intPlies: 4 });
	objAlphaBeta.step();
	intMove = objAlphaBeta.result().intMove;
	objAlphaBeta.start({ intPlies: 4 });
	while (!objAlphaBeta.step(1))
	{
		intIndex = 0;
	}
	check('carried on in slices it gives the same move (' + objChess.moveText(intMove) + ')', objAlphaBeta.result().intMove === intMove);
	objChess.fen('r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 0 1');
	objAlphaBeta.start({ intPlies: 4 });
	objAlphaBeta.step();
	check('scholar\'s mate found and the search stopped at the mate: ' + objChess.moveText(objAlphaBeta.result().intMove), objChess.moveText(objAlphaBeta.result().intMove) === 'h5f7' && objAlphaBeta.state().intDepth === 2);

	// 3. each pair of methods: games from the openings, each opening twice with the colours changed over
	arrOpenings = [
		'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
		'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
		'rnbqkbnr/ppp1pppp/8/3p4/3P4/8/PPP1PPPP/RNBQKBNR w KQkq - 0 2',
		'rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
		'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3',
		'rnbqkb1r/pppppp1p/5np1/8/2PP4/8/PP2PPPP/RNBQKBNR w KQkq - 0 3'
	];
	// the collapse
	strFen = 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';
	objChess.fen(strFen);
	objCollapse.start({ intPly: 0 }).step();
	objState = objCollapse.state();
	intCount = 0;
	for (intCell = 0; intCell < 729; intCell++)
	{
		intCount += (objState.arrCells[intCell] <= 2) ? 1 : 0;
	}
	check('collapse: gives a legal move and leaves the position as it was', objChess.moves().indexOf(objCollapse.result().intMove) >= 0 && objChess.fen() === objChess.fen(strFen).fen());
	check('collapse: measured ' + objState.intMeasured + ' of ' + objState.intPossible + ' cells, the rest never needed', intCount === objState.intMeasured && objState.intMeasured < objState.intPossible && objState.intMeasured + objState.arrUnneeded[1] + objState.arrUnneeded[2] + objState.arrUnneeded[3] === objState.intPossible);
	objChess.fen(strFen);
	objCollapse.start({ intPly: 0 });
	intCount = 0;
	while (!objCollapse.step(0))
	{
		intCount++;
	}
	check('collapse: carried on a unit at a time (' + intCount + ' units) it gives the same move', objCollapse.result().intMove === objState.intMove);
	objChess.fen('r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 0 1');
	objCollapse.start({ intPly: 0 }).step();
	check('collapse: scholar\'s mate is a plane that wins with no cell measured', objChess.moveText(objCollapse.result().intMove) === 'h5f7' && objCollapse.state().intMeasured === 0);
	objChess.fen('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1');
	objCollapse.start({ intPly: 0 }).step();
	check('collapse: a back rank mate is found though the move is not among the best 9 by value', objChess.moveText(objCollapse.result().intMove) === 'd1d8');
	objChess.reset();
	objCollapse = new JChessCollapse(objChess);
	for (intIndex = 0; intIndex < 40 && objChess.moves().length > 0; intIndex++)
	{
		objCollapse.start({ intPly: intIndex }).step();
		objChess.make(objCollapse.result().intMove);
		objChess.fen(objChess.fen());
	}
	objTally = objCollapse.tally();
	check('collapse: 40 plies of its own play, ' + objTally.intChecked + ' predictions checked: reply among the 9 in ' + objTally.intCovered + ', the one named in ' + objTally.intExpected + '; held ' + objTally.intHeld + ', better ' + objTally.intBetter + ', worse ' + objTally.intWorse, objTally.intChecked === 38 && objTally.intHeld + objTally.intBetter + objTally.intWorse === 38);

	// the faces: with every cell measured and read the collapse's way, the same choice as the collapse
	objChess.reset();
	objCollapse = new JChessCollapse(objChess);
	objWork = new JChessFaces(objChess, 'moves', 'trit');
	blnSame = true;
	for (intIndex = 0; intIndex < 30 && objChess.moves().length > 0; intIndex++)
	{
		objCollapse.start({ intPly: intIndex }).step();
		objWork.start({ intPly: intIndex }).step();
		blnSame = blnSame && (objCollapse.result().intMove === objWork.result().intMove);
		objChess.make(objCollapse.result().intMove);
		objChess.fen(objChess.fen());
	}
	check('faces: moves on the axes and read by trit, it chooses as the collapse does over 30 plies', blnSame);
	intCount = 0;
	for (intIndex = 0; intIndex < g_objJChessMethods.arrMethods.length; intIndex++)
	{
		intCount += (g_objJChessMethods.arrMethods[intIndex].strName.indexOf('faces-') === 0) ? 1 : 0;
	}
	check('faces: ' + intCount + ' variants on the list', intCount === 8);
	objChess.fen('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1');
	blnSame = true;
	for (intIndex = 0; intIndex < g_objJChessMethods.arrMethods.length; intIndex++)
	{
		if (g_objJChessMethods.arrMethods[intIndex].strName.indexOf('faces-') === 0)
		{
			objWork = g_objJChessMethods.arrMethods[intIndex].create(objChess);
			objWork.start({ intPly: 0 }).step();
			blnSame = blnSame && (objChess.moveText(objWork.result().intMove) === 'd1d8');
		}
	}
	check('faces: every variant finds the back rank mate', blnSame);

	// the wave
	objWave = new JChessWave(objChess);
	objChess.fen('r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 0 1');
	objWave.start({ numMegabytes: 4 }).step();
	check('wave: scholar\'s mate found, the root settling in ' + objWave.state().intTicks + ' ticks', objChess.moveText(objWave.result().intMove) === 'h5f7');
	objChess.fen('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1');
	objWave.start({ numMegabytes: 4 }).step();
	check('wave: the back rank mate found', objChess.moveText(objWave.result().intMove) === 'd1d8');
	objChess.reset();
	strFen = objChess.fen();
	objWave.start({ numMegabytes: 4, intPly: 0 }).step();
	objState = objWave.state();
	check('wave: from the start ' + objState.intTicks + ' ticks, ' + objState.intSteps + ' steps, ' + objState.intPeak + ' nonoids at once at most, ' + objState.intDeepest + ' moves deep; the position left as it was', objChess.fen() === strFen && objChess.moves().indexOf(objWave.result().intMove) >= 0 && objState.intSteps > objState.intTicks);
	intCount = 0;
	for (intIndex = 0; intIndex < objState.arrWidths.length; intIndex++)
	{
		intCount += objState.arrWidths[intIndex];
	}
	check('wave: the steps are the sum of the ticks\' widths, and the warps with work never more than the warps there are', intCount === objState.intSteps && objState.intWarpsWorking <= objState.intTicks * Math.ceil(Math.floor(4 * 1048576 / 82) / 32));
	// reposition: moves made on the same board (not set afresh), each compared with a wave started cold
	blnSame = true;
	intCount = 0;
	for (intIndex = 0; intIndex < 6; intIndex++)
	{
		objChess.make(objWave.result().intMove);
		objWave.start({ numMegabytes: 4, intPly: intIndex + 1 }).step();
		objWork = new JChessWave(objChess);
		objWork.start({ numMegabytes: 4 }).step();
		blnSame = blnSame && (objWork.result().intMove === objWave.result().intMove) && (objWave.state().intCarried > 0);
		intCount += objWave.state().intCarried;
	}
	check('wave: over 6 moves on one board the nonoids under the move played are carried over each time (' + intCount + ' in all) and the choice is the same as from a cold start', blnSame);

	// the learned weight
	jchessLearnedNet();
	intCount = 0;
	blnSame = true;
	for (intIndex = 0; intIndex < g_arrJChessLearned.length; intIndex++)
	{
		intCount += g_arrJChessLearned[intIndex][2];
		blnSame = blnSame && (g_objJChessLearned.objCounts[g_arrJChessLearned[intIndex][0]].intSeen === g_arrJChessLearned[intIndex][2]) && (g_objJChessLearned.objCounts[g_arrJChessLearned[intIndex][0]].intChosen === g_arrJChessLearned[intIndex][1]);
	}
	check('learned: ' + g_arrJChessLearned.length + ' patterns and ' + intCount + ' moves trained into the network in ' + g_objJChessLearned.numTrainMs + ' ms, and every count read back from its weights as given', blnSame && g_objJChessLearned.intSeen === intCount && intCount > 0);
	objChess.reset();
	strFen = objChess.fen();
	objWork = new JChessWeigher(objChess);
	check('learned: a never seen pattern is answered by the network with one it has', objWork.counts('queen|26|1|3|1').blnOwn === false && objWork.counts('queen|26|1|3|1').strFrom !== '' && objWork.counts(g_arrJChessLearned[0][0]).blnOwn === true);
	check('learned: as an infinitesimal a higher trit outranks any weight, and equal trits go to the heavier', objWork.infinitesimal(2, objChess.moves()[0]).greaterThan(objWork.infinitesimal(1, objChess.moves()[1])) && (objWork.infinitesimal(1, 729).compare(objWork.infinitesimal(1, 0)) === ((objWork.weight(729) > objWork.weight(0)) ? 1 : ((objWork.weight(729) < objWork.weight(0)) ? -1 : 0))));
	blnSame = true;
	arrNames = ['learned', 'collapse-learned', 'wave-learned'];
	for (intIndex = 0; intIndex < arrNames.length; intIndex++)
	{
		objWork = jchessMethodFind(arrNames[intIndex]).create(objChess);
		objWork.start({ intPly: 0, numMegabytes: 4 }).step();
		blnSame = blnSame && (objChess.moves().indexOf(objWork.result().intMove) >= 0) && (objChess.fen() === strFen);
	}
	check('learned: the player, the collapse picked by weight and the wave parted by weight each give a legal move and leave the position as it was', blnSame);

	// learning from games: a watcher told of moves, the counts going up, saved, loaded and put back
	objChess.reset();
	objWork = g_objJChessMethods.arrWatchers[0];
	strFen = jchessLearnedText(jchessLearnedExport());
	intCount = g_objJChessLearned.intSeen;
	objWork.mode('winner');
	objWork.start();
	objWork.move(objChess, objChess.moves()[0], { intSide: 0, strMethod: 'tree' });
	objChess.make(objChess.moves()[0]);
	objWork.move(objChess, objChess.moves()[0], { intSide: 1, strMethod: 'tree' });
	blnSame = (g_objJChessLearned.intSeen === intCount);
	objWork.end('white');
	check('watcher: learning from the winner, nothing is learned until the game ends, then only the winner\'s 20 moves seen and 1 chosen', blnSame && g_objJChessLearned.intSeen === intCount + 20 && g_objJChessLearned.intAdded === 1 && g_objJChessLearned.intGames === 1);
	objWork.mode('every');
	objWork.start();
	objWork.move(objChess, objChess.moves()[0], { intSide: 1, strMethod: 'tree' });
	check('watcher: learning from every move, a move is learned as it is made', g_objJChessLearned.intSeen === intCount + 40 && g_objJChessLearned.intAdded === 2);
	arrNames = jchessLearnedImport(jchessLearnedText(jchessLearnedExport()));
	blnSame = (arrNames !== null && arrNames.length === g_objJChessLearned.intPatterns && jchessLearnedImport('not a file of counts') === null);
	objWork.load(strFen);
	check('watcher: what was learned saves to text and reads back; text that is not its file is refused; the supplied counts load back in', blnSame && g_objJChessLearned.intSeen === intCount && jchessLearnedText(jchessLearnedExport()) === strFen);
	objWork.mode('winner');
	objWork.reset();
	objChess.reset();

	// the mate solver
	objWork = new JChessMate(objChess, 'alphabeta');
	objChess.fen('r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 0 1');
	objWork.start({ intPlies: 4 }).step();
	blnSame = (objWork.state().intMate === 1 && objChess.moveText(objWork.result().intMove) === 'h5f7');
	objChess.fen('r5rk/5p1p/5R2/4B3/8/8/7P/7K w - - 0 1');
	strFen = objChess.fen();
	objWork.start({ intPlies: 4 }).step();
	blnSame = blnSame && (objWork.state().intMate === 3 && objChess.moveText(objWork.result().intMove) === 'f6a6' && objChess.fen() === strFen);
	check('mate: a mate in 1 and a mate in 3 by checks are found, the position left as it was', blnSame);
	objChess.reset();
	objWork.start({ intPlies: 4 }).step();
	objCollapse = jchessMethodFind('alphabeta').create(objChess);
	objCollapse.start({ intPlies: 4 }).step();
	check('mate: with no mate in reach the move is alpha-beta\'s', objWork.state().intMate === 0 && objWork.result().intMove === objCollapse.result().intMove);

	arrNames = ['tree', 'cause', 'alphabeta', 'collapse'];
	if (strOnly_a !== undefined && strOnly_a.indexOf('+') > 0)
	{
		// a pair by name may be any two methods on the list, the variants included
		arrNames = strOnly_a.split('+');
	}
	if (intGames_a > 0)
	{
		fnPrint_a('');
		fnPrint_a((numTime_a !== undefined) ? ('matches: every method given ' + numTime_a + ' ms of work a move; reach is plies for the full tree and alpha-beta (before captures are played out), plies under each cell for the predictor, moves deep for the collapse') : 'matches: full tree at ' + objPlies.tree + ' plies, alpha-beta at ' + objPlies.alphabeta + ' plies with captures played out, the predictor and the collapse as they come');
	}
	for (intA = 0; intA < arrNames.length && intGames_a > 0; intA++)
	{
		for (intB = intA + 1; intB < arrNames.length; intB++)
		{
			if (strOnly_a === undefined || strOnly_a === '' || strOnly_a === arrNames[intA] || strOnly_a === arrNames[intB] || strOnly_a === (arrNames[intA] + '+' + arrNames[intB]) || strOnly_a === (arrNames[intB] + '+' + arrNames[intA]))
			{
			arrScore = [0, 0, 0];
			objWork = {};
			objWork[arrNames[intA]] = { intNodes: 0, intMoves: 0, intReach: 0 };
			objWork[arrNames[intB]] = { intNodes: 0, intMoves: 0, intReach: 0 };
			numStart = new Date().getTime();
			for (intGame = 0; intGame < intGames_a; intGame++)
			{
				if ((intGame % 2) === 0)
				{
					intOutcome = game(arrOpenings[Math.floor(intGame / 2) % arrOpenings.length], arrNames[intA], arrNames[intB], objWork);
				}
				else
				{
					intOutcome = -game(arrOpenings[Math.floor(intGame / 2) % arrOpenings.length], arrNames[intB], arrNames[intA], objWork);
				}
				arrScore[(intOutcome > 0) ? 0 : ((intOutcome < 0) ? 1 : 2)]++;
			}
			strLine = jchessMethodFind(arrNames[intA]).strTitle + ' ' + arrScore[0] + ', ' + jchessMethodFind(arrNames[intB]).strTitle + ' ' + arrScore[1] + ', drawn ' + arrScore[2];
			strLine += '   (nodes a move: ' + Math.round(objWork[arrNames[intA]].intNodes / Math.max(1, objWork[arrNames[intA]].intMoves)) + ' against ' + Math.round(objWork[arrNames[intB]].intNodes / Math.max(1, objWork[arrNames[intB]].intMoves)) + ((numTime_a !== undefined) ? ('; reach ' + (objWork[arrNames[intA]].intReach / Math.max(1, objWork[arrNames[intA]].intMoves)).toFixed(1) + ' against ' + (objWork[arrNames[intB]].intReach / Math.max(1, objWork[arrNames[intB]].intMoves)).toFixed(1)) : '') + ')  [' + Math.round((new Date().getTime() - numStart) / 1000) + ' s]';
			check(intGames_a + ' games: ' + strLine, (arrScore[0] + arrScore[1] + arrScore[2]) === intGames_a);
			for (intIndex = 0; intIndex < 2; intIndex++)
			{
				objWork = instance(arrNames[(intIndex === 0) ? intA : intB]);
				if (objWork.tally !== undefined)
				{
					objTally = objWork.tally();
					fnPrint_a('      ' + jchessMethodFind(arrNames[(intIndex === 0) ? intA : intB]).strTitle + ': predictions checked ' + objTally.intChecked + ': reply among those looked at ' + objTally.intCovered + ', the one named ' + objTally.intExpected + '; held ' + objTally.intHeld + ', better ' + objTally.intBetter + ', worse ' + objTally.intWorse);
				}
			}
			}
		}
	}

	fnPrint_a('');
	fnPrint_a((intFailed === 0) ? ('all ' + intChecks + ' checks passed') : (intFailed + ' of ' + intChecks + ' checks FAILED'));

	return intFailed === 0;
}
