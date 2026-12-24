// jchessmate.js - a method plugin: the mate solver. Chess's sudoku: "is there a forced mate in N" has one
// definite answer, found by a depth-first search with backtracking, and "there is none" ends as cleanly.
// For the side to move it looks for a mate in 1, then in 2, trying every move of both sides; then for a
// mate in 3 and in 4 where every one of its own moves gives check (every reply is still tried). A mate
// found is played, with the line as its proof: nothing about it is a guess. When there is none within
// that reach it hands the move to another method (alpha-beta), so it can play whole games.
// It uses only the engine's public members. Needs jchess.js, jchessmethods.js and the method handed to
// loaded first.
// © 2026 Cyborg Unicorn Pty Ltd

function JChessMate(objChess_a, strOther_a)
{
	var m_objChess = objChess_a;
	var m_objOther = jchessMethodFind(strOther_a).create(objChess_a);
	var m_strOther = jchessMethodFind(strOther_a).strTitle;
	var m_arrBuffers = [];
	var m_intNodes = 0;
	var m_intBudget = 0;
	var m_objState = null;

	// can the side to move force mate within intMoves_a of its own moves; when it can, m_objState.arrBest
	// holds the move at each ply that did it
	function attack(intMoves_a, blnChecks_a, intPly_a)
	{
		var arrMoves = buffer(intPly_a);
		var intCount = m_objChess.pseudo(arrMoves);
		var intMove = 0;
		var blnFound = false;
		var intCode;

		while (!blnFound && intMove < intCount && m_intNodes < m_intBudget)
		{
			intCode = arrMoves[intMove];
			m_objChess.push(intCode);
			if (m_objChess.safe() && (!blnChecks_a || m_objChess.check()))
			{
				m_intNodes++;
				if (defend(intMoves_a - 1, blnChecks_a, intPly_a + 1))
				{
					blnFound = true;
					m_objState.arrBest[intPly_a] = intCode;
				}
			}
			m_objChess.pop();
			intMove++;
		}

		return blnFound;
	}

	function buffer(intPly_a)
	{
		while (m_arrBuffers.length <= intPly_a)
		{
			m_arrBuffers.push(new Int16Array(256));
		}

		return m_arrBuffers[intPly_a];
	}

	// is the side to move mated whatever it does, the attacker having intMoves_a more moves: no reply and in
	// check is mate; otherwise every reply must still lose
	function defend(intMoves_a, blnChecks_a, intPly_a)
	{
		var arrMoves = buffer(intPly_a);
		var intCount = m_objChess.pseudo(arrMoves);
		var intMove = 0;
		var intLegal = 0;
		var blnMated = true;

		while (blnMated && intMove < intCount)
		{
			m_objChess.push(arrMoves[intMove]);
			if (m_objChess.safe())
			{
				intLegal++;
				m_intNodes++;
				if (intMoves_a <= 0 || !attack(intMoves_a, blnChecks_a, intPly_a + 1))
				{
					blnMated = false;
				}
			}
			m_objChess.pop();
			intMove++;
		}
		if (intLegal === 0)
		{
			blnMated = m_objChess.check();
		}

		return blnMated;
	}

	// the proof as text: my move, then against their first reply my next, and so on to the mate
	function line(intMoves_a, blnChecks_a)
	{
		var strLine = '';
		var intMade = 0;
		var intLeft = intMoves_a;
		var arrMoves;
		var blnGo = true;

		while (blnGo)
		{
			if (attack(intLeft, blnChecks_a, 0))
			{
				strLine += ((strLine === '') ? '' : ' ') + m_objChess.moveText(m_objState.arrBest[0]);
				m_objChess.push(m_objState.arrBest[0]);
				intMade++;
				intLeft--;
				arrMoves = m_objChess.moves();
				if (arrMoves.length === 0 || intLeft <= 0)
				{
					strLine += '#';
					blnGo = false;
				}
				else
				{
					strLine += ' ' + m_objChess.moveText(arrMoves[0]);
					m_objChess.push(arrMoves[0]);
					intMade++;
				}
			}
			else
			{
				blnGo = false;
			}
		}
		while (intMade > 0)
		{
			m_objChess.pop();
			intMade--;
		}

		return strLine;
	}

	// the search for a mate: 1 and 2 with every move, 3 and 4 with checks only
	function solve()
	{
		var objState = m_objState;
		var arrTries = [[1, false], [2, false], [3, true], [4, true]];
		var intTry = 0;

		while (objState.intMate === 0 && intTry < arrTries.length && m_intNodes < m_intBudget)
		{
			objState.arrBest = [];
			if (attack(arrTries[intTry][0], arrTries[intTry][1], 0))
			{
				objState.intMate = arrTries[intTry][0];
				objState.blnChecks = arrTries[intTry][1];
				objState.intMove = objState.arrBest[0];
			}
			intTry++;
		}
		objState.intNodes = m_intNodes;
		if (objState.intMate > 0)
		{
			m_intBudget = 100000000;
			objState.strLine = line(objState.intMate, objState.blnChecks);
			objState.arrLines.push('  mate in ' + objState.intMate + ' found (' + objState.intNodes + ' nodes' + (objState.blnChecks ? ', every move of mine a check' : '') + '): ' + objState.strLine + '  (shown against the first reply; every reply was tried)');
		}
		else
		{
			objState.arrLines.push('  no mate within reach (' + objState.intNodes + ' nodes): handed to ' + m_strOther);
			m_objOther.start(objState.objOptions);
		}
		objState.blnSolved = true;
	}

	this.draw = function(objContext_a, intWidth_a, intHeight_a)
	{
		if (m_objState.intMate > 0)
		{
			objContext_a.fillStyle = '#0e1116';
			objContext_a.fillRect(0, 0, intWidth_a, intHeight_a);
			objContext_a.textBaseline = 'middle';
			objContext_a.textAlign = 'left';
			objContext_a.font = '16px sans-serif';
			objContext_a.fillStyle = '#2f8a4a';
			objContext_a.fillText('mate in ' + m_objState.intMate + ': settled, not judged', 8, 20);
			objContext_a.font = '14px monospace';
			objContext_a.fillStyle = '#c9d2de';
			objContext_a.fillText(m_objState.strLine, 8, 46);
		}
		else if (m_objState.blnSolved && m_objOther.draw !== undefined)
		{
			m_objOther.draw(objContext_a, intWidth_a, intHeight_a);
		}
	};

	this.html = function()
	{
		var strHtml = '';

		if (m_objState.intMate > 0)
		{
			strHtml = '<div class="gsLevelLine">mate in ' + m_objState.intMate + ': ' + m_objState.strLine + '</div><div class="gsLevelLine">' + m_objState.intNodes + ' nodes. Every reply was tried; the line is shown against the first.</div>';
		}
		else
		{
			strHtml = '<div class="gsLevelLine">no mate within reach (' + m_objState.intNodes + ' nodes): the move is ' + m_strOther + '\'s</div>' + ((m_objState.blnSolved && m_objOther.html !== undefined) ? m_objOther.html() : '');
		}

		return strHtml;
	};

	this.lines = function()
	{
		var arrResult = m_objState.arrLines;

		m_objState.arrLines = [];
		if (m_objState.blnSolved && m_objState.intMate === 0 && m_objOther.lines !== undefined)
		{
			arrResult = arrResult.concat(m_objOther.lines());
		}

		return arrResult;
	};

	this.result = function()
	{
		var objResult = { intMove: m_objState.intMove, intScore: 100000 - m_objState.intMate, intNodes: m_objState.intNodes, intReach: m_objState.intMate * 2 - 1 };
		var objOther;

		if (m_objState.intMate === 0)
		{
			objOther = m_objOther.result();
			objResult = { intMove: objOther.intMove, intScore: objOther.intScore, intNodes: m_objState.intNodes + objOther.intNodes, intReach: objOther.intReach };
		}

		return objResult;
	};

	// the options are passed on to the method the move is handed to
	this.start = function(objOptions_a)
	{
		m_intNodes = 0;
		m_intBudget = 400000;
		m_objState = { objOptions: objOptions_a || {}, arrBest: [], arrLines: [], strLine: '', intMate: 0, intMove: -1, intNodes: 0, blnChecks: false, blnSolved: false };

		return this;
	};

	this.state = function()
	{
		return m_objState;
	};

	this.step = function(numMilliseconds_a)
	{
		var blnDone = true;

		if (!m_objState.blnSolved)
		{
			solve();
			blnDone = (m_objState.intMate > 0);
		}
		else if (m_objState.intMate === 0)
		{
			blnDone = m_objOther.step(numMilliseconds_a);
		}
		if (!blnDone && numMilliseconds_a === undefined)
		{
			blnDone = m_objOther.step();
		}

		return blnDone;
	};
}

jchessMethodRegister({
	strName: 'mate',
	strTitle: 'mate solver, then alpha-beta',
	strNote: 'Looks for a forced mate (in 1 or 2 with every move, in 3 or 4 by checks) and plays it with the line as proof; with none in reach the move is alpha-beta\'s.',
	create: function(objChess_a) { return new JChessMate(objChess_a, 'alphabeta'); }
});
