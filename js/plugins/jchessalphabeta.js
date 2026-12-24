// jchessalphabeta.js - a method plugin: alpha-beta, the usual way a chess program searches.
// Depth by depth (iterative deepening), captures tried first, branches cut as soon as they cannot change the
// answer, and at the end of each line the captures played out (quiescence) so a line is not judged in the
// middle of an exchange. It uses only the engine's public members.
// Needs jchess.js and jchessmethods.js loaded first.
// © 2026 Cyborg Unicorn Pty Ltd

function JChessAlphaBeta(objChess_a)
{
	var m_objChess = objChess_a;
	var m_intInfinity = 1000000;
	var m_intMate = 100000;
	var m_intQuietDepth = 8;
	var m_arrBuffers = [];
	var m_arrGains = [];
	var m_objState = null;
	var m_intNodes = 0;
	var m_intCuts = 0;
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

	// with a time given: every so many nodes, look at the clock; past the time, everything unwinds
	function clock()
	{
		m_intTick--;
		if (m_intTick <= 0)
		{
			m_intTick = 2000;
			if (m_objState.numTime !== undefined && m_objState.intDepth > 1 && (m_numUsed + new Date().getTime() - m_numStepStart) >= m_objState.numTime)
			{
				m_blnStop = true;
			}
		}
	}

	// the moves at this ply into its buffer, the ones that take most first; returns the count.
	// intFirst_a, when it is one of them, goes to the front (the best move of the depth before).
	function ordered(intPly_a, intFirst_a)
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
			arrGains[intMove] = (arrMoves[intMove] === intFirst_a) ? m_intInfinity : m_objChess.gain(arrMoves[intMove]);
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

	// the end of a line: stand on the static value, or play out the captures that improve on it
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
		clock();
		if (intBest < intBeta_a && intLeft_a > 0 && !m_blnStop)
		{
			if (intBest > intAlpha)
			{
				intAlpha = intBest;
			}
			intCount = ordered(intPly_a, -1);
			arrMoves = m_arrBuffers[intPly_a];
			arrGains = m_arrGains[intPly_a];
			blnGo = true;
			while (blnGo && !m_blnStop && intMove < intCount)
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
								m_intCuts++;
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

	// the value of the position for the side to move, intDepth_a plies ahead, given that the side to move
	// already has intAlpha_a elsewhere and the other side will not allow more than intBeta_a
	function search(intDepth_a, intAlpha_a, intBeta_a, intPly_a)
	{
		var intBest = -m_intInfinity;
		var intAlpha = intAlpha_a;
		var intLegal = 0;
		var arrMoves;
		var intCount;
		var intMove = 0;
		var intScore;
		var blnGo = true;

		if (intDepth_a <= 0)
		{
			if (m_objState.blnQuiet)
			{
				intBest = quiet(intAlpha_a, intBeta_a, intPly_a, m_intQuietDepth);
			}
			else
			{
				m_intNodes++;
				intBest = m_objChess.value();
			}
		}
		else
		{
			m_intNodes++;
			clock();
			intCount = ordered(intPly_a, -1);
			arrMoves = m_arrBuffers[intPly_a];
			while (blnGo && !m_blnStop && intMove < intCount)
			{
				m_objChess.push(arrMoves[intMove]);
				if (m_objChess.safe())
				{
					intLegal++;
					intScore = -search(intDepth_a - 1, -intBeta_a, -intAlpha, intPly_a + 1);
					if (intScore > intBest)
					{
						intBest = intScore;
						if (intScore > intAlpha)
						{
							intAlpha = intScore;
						}
						if (intScore >= intBeta_a)
						{
							// the other side has better elsewhere and will not come here: the rest is cut
							m_intCuts++;
							blnGo = false;
						}
					}
				}
				m_objChess.pop();
				intMove++;
			}
			if (intLegal === 0)
			{
				intBest = m_objChess.check() ? (intPly_a - m_intMate) : 0;
			}
		}

		return intBest;
	}

	// one unit of work: one move at the root, searched to the depth of this round
	function unit()
	{
		var objState = m_objState;
		var objMove;
		var intScore;
		var intIndex;
		var objBest;

		if (objState.arrRoot.length === 0)
		{
			objState.blnDone = true;
		}
		else
		{
			objMove = objState.arrRoot[objState.intNext];
			m_objChess.push(objMove.intCode);
			intScore = -search(objState.intDepth - 1, -m_intInfinity, -objState.intAlpha, 1);
			m_objChess.pop();
			if (m_blnStop)
			{
				// out of time part way through this move: what this round has so far stands, or the round before
				if (objState.intNext > 0)
				{
					objState.intMove = objState.arrRoot[objState.intBest].intCode;
					objState.intScore = objState.arrRoot[objState.intBest].intScore;
				}
				objState.arrLines.push('  depth ' + objState.intDepth + ': out of time after ' + objState.intNext + ' of ' + objState.arrRoot.length + ' moves');
				objState.blnDone = true;
			}
			else
			{
			objMove.intScore = intScore;
			objMove.blnBound = (intScore <= objState.intAlpha && objState.intNext > 0);
			if (intScore > objState.intAlpha || objState.intNext === 0)
			{
				objState.intAlpha = intScore;
				objState.intBest = objState.intNext;
			}
			objState.intNext++;
			if (objState.intNext >= objState.arrRoot.length)
			{
				// the round is over: its best move goes first for the next, one ply deeper
				objBest = objState.arrRoot[objState.intBest];
				objState.intMove = objBest.intCode;
				objState.intScore = objBest.intScore;
				objState.intReach = objState.intDepth;
				objState.arrRounds.push({ intDepth: objState.intDepth, strMove: objBest.strText, intScore: objBest.intScore, intNodes: m_intNodes, intCuts: m_intCuts });
				objState.arrLines.push('  depth ' + objState.intDepth + ': ' + objBest.strText + ' ' + objBest.intScore + ', ' + m_intNodes + ' nodes, ' + m_intCuts + ' cuts');
				objState.arrRoot.splice(objState.intBest, 1);
				objState.arrRoot.unshift(objBest);
				for (intIndex = 0; intIndex < objState.arrRoot.length; intIndex++)
				{
					objState.arrRoot[intIndex].intLast = objState.arrRoot[intIndex].intScore;
				}
				if (objState.intDepth >= objState.intPlies || objBest.intScore > m_intMate - 1000 || objBest.intScore < 1000 - m_intMate)
				{
					objState.blnDone = true;
				}
				else
				{
					objState.intDepth++;
					objState.intNext = 0;
					objState.intBest = 0;
					objState.intAlpha = -m_intInfinity;
				}
			}
			}
		}
		objState.intNodes = m_intNodes;
		objState.intCuts = m_intCuts;
	}

	// the root's moves as bars: the value each came to, or grey where it was cut as no better than the best
	this.draw = function(objContext_a, intWidth_a, intHeight_a)
	{
		var objState = m_objState;
		var intRow = Math.max(7, Math.min(18, Math.floor((intHeight_a - 30) / Math.max(1, objState.arrRoot.length))));
		var intMid = Math.floor(intWidth_a * 0.5);
		var intSpan = Math.floor(intWidth_a * 0.4);
		var intIndex;
		var objMove;
		var intY;
		var numShare;

		objContext_a.fillStyle = '#0e1116';
		objContext_a.fillRect(0, 0, intWidth_a, intHeight_a);
		objContext_a.font = '12px sans-serif';
		objContext_a.textBaseline = 'middle';
		objContext_a.textAlign = 'left';
		objContext_a.fillStyle = '#c9d2de';
		objContext_a.fillText('depth ' + objState.intDepth + ' of ' + objState.intPlies + ': move ' + Math.min(objState.intNext + (objState.blnDone ? 0 : 1), objState.arrRoot.length) + ' of ' + objState.arrRoot.length + '. Bars: the value of each move (right is good, the scale is +/- 5 pawns). Grey: cut, no better than the best.', 4, 10);
		objContext_a.strokeStyle = '#2a3442';
		objContext_a.beginPath();
		objContext_a.moveTo(intMid + 0.5, 22);
		objContext_a.lineTo(intMid + 0.5, intHeight_a);
		objContext_a.stroke();
		objContext_a.font = Math.max(7, Math.min(12, intRow - 2)) + 'px monospace';
		for (intIndex = 0; intIndex < objState.arrRoot.length; intIndex++)
		{
			objMove = objState.arrRoot[intIndex];
			intY = 24 + intIndex * intRow;
			objContext_a.fillStyle = (objMove.intCode === objState.intMove) ? '#ffffff' : '#9aa7b8';
			objContext_a.fillText(objMove.strText, 4, intY + intRow / 2);
			if (objMove.intScore !== null)
			{
				numShare = Math.max(-1, Math.min(1, objMove.intScore / 500));
				objContext_a.fillStyle = objMove.blnBound ? '#3c4654' : ((numShare >= 0) ? '#2f7d45' : '#93342b');
				if (objMove.blnBound)
				{
					objContext_a.fillRect(intMid - 3, intY + 2, 6, Math.max(2, intRow - 4));
				}
				else if (numShare >= 0)
				{
					objContext_a.fillRect(intMid, intY + 2, Math.max(1, numShare * intSpan), Math.max(2, intRow - 4));
				}
				else
				{
					objContext_a.fillRect(intMid + numShare * intSpan, intY + 2, Math.max(1, -numShare * intSpan), Math.max(2, intRow - 4));
				}
				objContext_a.fillStyle = '#7d8a9b';
				objContext_a.fillText(objMove.blnBound ? 'cut' : ('' + objMove.intScore), 60, intY + intRow / 2);
			}
		}
	};

	// the rounds so far as a table
	this.html = function()
	{
		var objState = m_objState;
		var strHtml = '<table class="gsTable"><tr><th class="gsCell">depth</th><th class="gsCell">best</th><th class="gsCell">value</th><th class="gsCell">nodes so far</th><th class="gsCell">cuts so far</th></tr>';
		var intIndex;

		for (intIndex = 0; intIndex < objState.arrRounds.length; intIndex++)
		{
			strHtml += '<tr><td class="gsCell">' + objState.arrRounds[intIndex].intDepth + '</td><td class="gsCell">' + objState.arrRounds[intIndex].strMove + '</td><td class="gsCell">' + objState.arrRounds[intIndex].intScore + '</td><td class="gsCell">' + objState.arrRounds[intIndex].intNodes + '</td><td class="gsCell">' + objState.arrRounds[intIndex].intCuts + '</td></tr>';
		}
		strHtml += '</table>';
		strHtml += '<div class="gsLevelLine">' + objState.intNodes + ' nodes, ' + objState.intCuts + ' branches cut' + (objState.blnQuiet ? ', captures played out at the end of each line' : '') + '</div>';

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
		return { intMove: m_objState.intMove, intScore: m_objState.intScore, intNodes: m_objState.intNodes, intReach: m_objState.intReach };
	};

	// { intPlies: 4, blnQuiet: true, numTime }. With numTime (milliseconds of work) the depth is not limited:
	// it goes round after round until the time is used, and answers with the best found by then.
	this.start = function(objOptions_a)
	{
		var objOptions = objOptions_a || {};
		var arrCodes = m_objChess.moves();
		var arrRoot = [];
		var intIndex;

		for (intIndex = 0; intIndex < arrCodes.length; intIndex++)
		{
			arrRoot.push({ intCode: arrCodes[intIndex], strText: m_objChess.moveText(arrCodes[intIndex]), intScore: null, intLast: 0, blnBound: false, intGain: m_objChess.gain(arrCodes[intIndex]) });
		}
		arrRoot.sort(function(objA_a, objB_a)
		{
			return objB_a.intGain - objA_a.intGain;
		});
		m_intNodes = 0;
		m_intCuts = 0;
		m_intTick = 0;
		m_numUsed = 0;
		m_blnStop = false;
		m_objState = {
			numTime: objOptions.numTime,
			intReach: 0,
			intPlies: (objOptions.numTime !== undefined) ? 64 : ((objOptions.intPlies === undefined) ? 4 : Math.max(1, objOptions.intPlies)),
			blnQuiet: (objOptions.blnQuiet === undefined) ? true : objOptions.blnQuiet,
			arrRoot: arrRoot,
			arrRounds: [],
			arrLines: [],
			intDepth: 1,
			intNext: 0,
			intBest: 0,
			intAlpha: -m_intInfinity,
			intMove: -1,
			intScore: 0,
			intNodes: 0,
			intCuts: 0,
			blnDone: false
		};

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

		m_numStepStart = numStart;
		while (blnGo)
		{
			unit();
			if (m_objState.blnDone)
			{
				blnGo = false;
			}
			else if (numMilliseconds_a !== undefined && (new Date().getTime() - numStart) >= numMilliseconds_a)
			{
				blnGo = false;
			}
		}
		m_numUsed += new Date().getTime() - numStart;

		return m_objState.blnDone;
	};
}

jchessMethodRegister({
	strName: 'alphabeta',
	strTitle: 'alpha-beta',
	strNote: 'The usual method: depth by depth, captures first, branches cut when they cannot change the answer, captures played out at the end of each line.',
	create: function(objChess_a) { return new JChessAlphaBeta(objChess_a); }
});
