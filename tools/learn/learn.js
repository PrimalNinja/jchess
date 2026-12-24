// learn.js - makes the counts the learned plugin weighs moves by. A plain script: load jchess.js,
// jneuralnetwork.js, jchessmethods.js and the plugins first, then call jchessLearn(fnPrint, intGames, intSeed).
// Alpha-beta (4 plies, captures played out) plays itself. To make the games differ, each starts with 6
// moves picked at random (seeded, so a run can be repeated). From then on, at every position, each legal
// move's pattern is counted as seen and the pattern of the move alpha-beta played as chosen.
// Returns the rows [pattern, chosen, seen], most seen first.
// © 2026 Cyborg Unicorn Pty Ltd

function jchessLearn(fnPrint_a, intGames_a, intSeed_a)
{
	var objChess = new JChess();
	var objWeigher = new JChessWeigher(objChess);
	var objMethod = jchessMethodFind('alphabeta').create(objChess);
	var objCounts = {};
	var arrRows = [];
	var intSeed = intSeed_a;
	var numStart = new Date().getTime();
	var intPositions = 0;
	var intGame;
	var intPly;
	var arrMoves;
	var intMove;
	var intChosen;
	var strKey;
	var blnGo;

	for (intGame = 0; intGame < intGames_a; intGame++)
	{
		objChess.reset();
		intPly = 0;
		blnGo = true;
		while (blnGo)
		{
			arrMoves = objChess.moves();
			if (arrMoves.length === 0 || intPly >= 90)
			{
				blnGo = false;
			}
			else if (intPly < 6)
			{
				intSeed = (intSeed * 1103515245 + 12345) % 2147483648;
				objChess.make(arrMoves[Math.floor(intSeed / 65536) % arrMoves.length]);
				intPly++;
			}
			else
			{
				objMethod.start({ intPlies: 4, intPly: intPly }).step();
				intChosen = objMethod.result().intMove;
				for (intMove = 0; intMove < arrMoves.length; intMove++)
				{
					strKey = objWeigher.key(arrMoves[intMove]);
					if (objCounts[strKey] === undefined)
					{
						objCounts[strKey] = [strKey, 0, 0];
						arrRows.push(objCounts[strKey]);
					}
					objCounts[strKey][2]++;
					if (arrMoves[intMove] === intChosen)
					{
						objCounts[strKey][1]++;
					}
				}
				intPositions++;
				objChess.make(intChosen);
				intPly++;
			}
		}
		if ((intGame + 1) % 10 === 0)
		{
			fnPrint_a((intGame + 1) + ' games, ' + intPositions + ' positions, ' + arrRows.length + ' patterns, ' + Math.round((new Date().getTime() - numStart) / 1000) + ' s');
		}
	}
	arrRows.sort(function(arrA_a, arrB_a)
	{
		return (arrB_a[2] - arrA_a[2]) || ((arrA_a[0] < arrB_a[0]) ? -1 : 1);
	});
	fnPrint_a(intPositions + ' positions from ' + intGames_a + ' games: ' + arrRows.length + ' patterns');

	return arrRows;
}
