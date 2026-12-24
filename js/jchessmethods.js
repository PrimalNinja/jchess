// jchessmethods.js - the methods a side can move by, kept in one list so that any two can play each other
// and a new one can be added as a plugin: a script that calls jchessMethodRegister().
// Needs jchess.js loaded first; the nonoid predictor is listed when poc4.js and jchesscause.js are loaded too.
// © 2026 Cyborg Unicorn Pty Ltd
//
// A method is { strName, strTitle, strNote, create }:
//   strName    its name in code, unique
//   strTitle   its name on the page
//   strNote    a line about it for the page (may be left out)
//   create     function(objChess) returning an object with
//                start(objOptions)            begin choosing a move in the position objChess holds. The options
//                                             are the page's: intPlies, numMegabytes, blnCut, blnShuffle,
//                                             strReader, intPly. Take what applies.
//                step(numMilliseconds)        carry on for about that long (to the end when left out); true
//                                             when done. The position must be left as it was found.
//                result()                     { intMove, intScore, intNodes }: the move as a code (-1 for none),
//                                             its value for the side moving, the nodes looked at
//              and, for the page, any of
//                lines()                      new lines for the log since it was last asked (an array)
//                html()                       the method's numbers, for the bottom left
//                draw(objContext, intWidth, intHeight)   its picture, for the top right

var g_objJChessMethods = { arrMethods: [], arrWatchers: [] };

// the method of a name, or null
function jchessMethodFind(strName_a)
{
	var objResult = null;
	var intIndex;

	for (intIndex = 0; intIndex < g_objJChessMethods.arrMethods.length; intIndex++)
	{
		if (g_objJChessMethods.arrMethods[intIndex].strName === strName_a)
		{
			objResult = g_objJChessMethods.arrMethods[intIndex];
		}
	}

	return objResult;
}

// add a method to the list; one of the same name is replaced
// A watcher is told about every game played on the page, whoever plays it, and may learn from it. It need not
// be one of the players. jchessWatcherRegister() takes an object with strName and strTitle and any of:
//   arrModes             [{ strName, strTitle }], shown as a select; mode(strName) sets one, mode() gives the one set
//   start()              a game begins, or the position was set afresh
//   move(objChess, intCode, objInfo)   a move is about to be made: the engine is at the position before it;
//                        objInfo is { intSide: 0 white 1 black, strMethod: the method's name or 'person' }
//   back(intMoves)       that many moves were taken back
//   end(strResult)       the game ended: 'white', 'black' or 'draw'
//   status()             a line of text for the page
//   save()               { strName, strText }: a file for the person to keep
//   load(strText)        a file given back; returns true when taken
//   reset()              back to how it was supplied
// The same name again replaces the earlier one.
function jchessWatcherRegister(objWatcher_a)
{
	var arrWatchers = g_objJChessMethods.arrWatchers;
	var intAt = arrWatchers.length;
	var intWatcher;

	for (intWatcher = 0; intWatcher < arrWatchers.length; intWatcher++)
	{
		if (arrWatchers[intWatcher].strName === objWatcher_a.strName)
		{
			intAt = intWatcher;
		}
	}
	arrWatchers[intAt] = objWatcher_a;

	return objWatcher_a;
}

function jchessMethodRegister(objMethod_a)
{
	var intFound = -1;
	var intIndex;

	for (intIndex = 0; intIndex < g_objJChessMethods.arrMethods.length; intIndex++)
	{
		if (g_objJChessMethods.arrMethods[intIndex].strName === objMethod_a.strName)
		{
			intFound = intIndex;
		}
	}
	if (intFound >= 0)
	{
		g_objJChessMethods.arrMethods[intFound] = objMethod_a;
	}
	else
	{
		g_objJChessMethods.arrMethods.push(objMethod_a);
	}

	return objMethod_a;
}

// the full tree (the engine's own search) as a method.
// With numTime in the options it goes depth by depth (1 ply, then 2, then 3...) until that many milliseconds
// of work are used, and answers with the last depth it finished.
function JChessMethodTree(objChess_a)
{
	var m_objChess = objChess_a;
	var m_objSearch = null;
	var m_objDone = null;
	var m_objOptions = null;
	var m_intDepth = 0;
	var m_intNodes = 0;
	var m_numUsed = 0;

	// with a time given and no guard, the guard is 1 megabyte: fewer levels are held, so the search can be
	// stopped at short notice
	function begin()
	{
		m_objSearch = m_objChess.searchStart({ intPlies: m_intDepth, numMegabytes: (m_objOptions.numTime !== undefined && m_objOptions.numMegabytes === undefined) ? 1 : m_objOptions.numMegabytes, blnCut: m_objOptions.blnCut, blnShuffle: m_objOptions.blnShuffle });
	}

	this.result = function()
	{
		var objSearch = (m_objDone !== null) ? m_objDone : m_objSearch;

		return { intMove: objSearch.intMove, intScore: objSearch.intScore, intNodes: m_intNodes + ((m_objSearch !== m_objDone) ? m_objSearch.intNodes : 0), intReach: objSearch.intPlies };
	};

	this.search = function()
	{
		return (m_objDone !== null) ? m_objDone : m_objSearch;
	};

	this.start = function(objOptions_a)
	{
		m_objOptions = objOptions_a || {};
		m_objDone = null;
		m_intNodes = 0;
		m_numUsed = 0;
		m_intDepth = (m_objOptions.numTime === undefined) ? m_objOptions.intPlies : 1;
		begin();

		return this;
	};

	this.step = function(numMilliseconds_a)
	{
		var numStart = new Date().getTime();
		var blnDone = false;
		var blnGo = true;
		var numLeft;
		var numSlice;

		if (m_objOptions.numTime === undefined)
		{
			blnDone = m_objChess.searchStep(m_objSearch, numMilliseconds_a);
		}
		else
		{
			while (blnGo)
			{
				numLeft = m_objOptions.numTime - m_numUsed - (new Date().getTime() - numStart);
				numSlice = (numMilliseconds_a === undefined) ? numLeft : Math.min(numLeft, numMilliseconds_a - (new Date().getTime() - numStart));
				if (numLeft <= 0 && m_objDone !== null)
				{
					blnDone = true;
					blnGo = false;
				}
				else if (numSlice <= 0 && m_objDone !== null)
				{
					blnGo = false;
				}
				else if (m_objChess.searchStep(m_objSearch, Math.max(1, numSlice)))
				{
					m_objDone = m_objSearch;
					m_intNodes += m_objSearch.intNodes;
					if (m_intDepth >= 12)
					{
						blnDone = true;
						blnGo = false;
					}
					else
					{
						m_intDepth++;
						begin();
					}
				}
			}
			m_numUsed += new Date().getTime() - numStart;
		}

		return blnDone;
	};
}

// the nonoid predictor as a method.
// With numTime in the options it fills the cuboid with 1 ply looked at under each cell, then 2, then 3...
// until that many milliseconds of work are used, and answers with the last cuboid it finished.
function JChessMethodCause(objChess_a)
{
	var m_objChess = objChess_a;
	var m_objCause = new JChessCause(objChess_a);
	var m_objOptions = null;
	var m_objDone = null;
	var m_intLeaf = 0;
	var m_intNodes = 0;
	var m_numUsed = 0;
	var m_blnFilled = false;

	function begin()
	{
		if (m_objOptions.intPly !== undefined && m_objDone !== null)
		{
			m_objCause.forget(m_objOptions.intPly);
		}
		m_blnFilled = false;
		if (m_objOptions.numTime === undefined)
		{
			m_objCause.start({ strReader: m_objOptions.strReader, intPly: m_objOptions.intPly });
		}
		else
		{
			m_objCause.start({ strReader: m_objOptions.strReader, intPly: m_objOptions.intPly, intLeafPlies: m_intLeaf });
		}
	}

	this.cause = function()
	{
		return m_objCause;
	};

	this.result = function()
	{
		var objState = m_objCause.state();
		var objResult = { intMove: objState.intMove, intScore: (objState.intBest >= 0) ? objState.arrPlanes[objState.intBest].intCarefulRaw : 0, intNodes: m_intNodes + (m_blnFilled ? 0 : objState.intNodes), intReach: objState.intLeafPlies };

		if (m_objDone !== null)
		{
			objResult.intMove = m_objDone.intMove;
			objResult.intScore = m_objDone.intScore;
			objResult.intReach = m_objDone.intReach;
		}

		return objResult;
	};

	this.start = function(objOptions_a)
	{
		m_objOptions = objOptions_a || {};
		m_objDone = null;
		m_intNodes = 0;
		m_numUsed = 0;
		m_intLeaf = 1;
		begin();

		return this;
	};

	this.step = function(numMilliseconds_a)
	{
		var numStart = new Date().getTime();
		var blnDone = false;
		var blnGo = true;
		var numLeft;
		var numSlice;
		var objState;

		if (m_objOptions.numTime === undefined)
		{
			blnDone = m_objCause.step(numMilliseconds_a);
		}
		else
		{
			while (blnGo)
			{
				numLeft = m_objOptions.numTime - m_numUsed - (new Date().getTime() - numStart);
				numSlice = (numMilliseconds_a === undefined) ? numLeft : Math.min(numLeft, numMilliseconds_a - (new Date().getTime() - numStart));
				if (numLeft <= 0 && m_objDone !== null)
				{
					blnDone = true;
					blnGo = false;
				}
				else if (numSlice <= 0 && m_objDone !== null)
				{
					blnGo = false;
				}
				else if (m_objCause.step(Math.max(1, numSlice)))
				{
					objState = m_objCause.state();
					m_objDone = { intMove: objState.intMove, intScore: (objState.intBest >= 0) ? objState.arrPlanes[objState.intBest].intCarefulRaw : 0, intReach: m_intLeaf };
					m_intNodes += objState.intNodes;
					m_blnFilled = true;
					if (m_intLeaf >= 6)
					{
						blnDone = true;
						blnGo = false;
					}
					else
					{
						m_intLeaf++;
						begin();
					}
				}
			}
			m_numUsed += new Date().getTime() - numStart;
		}

		return blnDone;
	};
}

jchessMethodRegister({
	strName: 'tree',
	strTitle: 'full tree',
	strNote: 'Every line to the depth given, held by address and folded up.',
	create: function(objChess_a) { return new JChessMethodTree(objChess_a); }
});

if (typeof JChessCause !== 'undefined')
{
	jchessMethodRegister({
		strName: 'cause',
		strTitle: 'nonoid predictor',
		strNote: 'A 9 x 9 x 9 cuboid of outcomes read from its faces.',
		create: function(objChess_a) { return new JChessMethodCause(objChess_a); }
	});
}
