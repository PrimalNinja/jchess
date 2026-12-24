// jchessgame.js - the JChess demonstration page: a small board to play on, and the rest of the screen
// showing what the engine is doing while it does it. Needs jchess.js, poc4.js, jchesscause.js and
// jchessmethods.js loaded first; method plugins are loaded after jchessmethods.js.
// One instance per root element; several can run on one page.
// © 2026 Cyborg Unicorn Pty Ltd

function JChessGame(strRoot_a)
{
	var m_strRoot = strRoot_a;
	var m_objChess = new JChess();
	var m_objGame = null;
	var m_objCause = new JChessCause(m_objChess);	// the nonoid predictor
	var m_objCauseState = null;		// its prediction in progress, or the last one finished
	var m_objCauseLayout = null;	// where its planes were drawn, for the pointer
	var m_objPredicted = null;		// the replies the predictor expects to the move it has just made
	var m_objNextPredicted = null;
	var m_strShown = 'tree';		// which method's analysis the screen shows: tree, cause, or a plugin's name
	var m_objPlugins = {};			// one instance of each plugin method used, by name
	var m_objPlugin = null;			// the plugin at work, or the last one that was
	var m_objPluginMethod = null;
	var m_objMatch = null;			// a match in progress: { strA, strB, intGame, intGames, arrScore }
	var m_arrKeys = [];				// the position after each move, for a draw by repetition
	var m_arrOpenings = [
		'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
		'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
		'rnbqkbnr/ppp1pppp/8/3p4/3P4/8/PPP1PPPP/RNBQKBNR w KQkq - 0 2',
		'rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
		'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3',
		'rnbqkb1r/pppppp1p/5np1/8/2PP4/8/PP2PPPP/RNBQKBNR w KQkq - 0 3'
	];
	var m_intReplies = 0;			// replies seen after a prediction, how many were the one predicted, how many more were in the block
	var m_intHits = 0;
	var m_intInBlock = 0;
	var m_intCauseLogged = 0;
	var m_intHoverX = -1;
	var m_intHoverY = -1;
	var m_intHoverZ = -1;
	var m_objSearch = null;			// the search in progress, or the last one finished
	var m_objPeek = null;			// what the slot grids show
	var m_blnThinking = false;
	var m_blnOver = false;
	var m_blnAtRoot = false;		// the position is still the one m_objSearch started from
	var m_arrLog = [];
	var m_arrLegal = [];			// the legal moves here: { intCode, strText, intFrom, intTo, intCell, intVerdict }
	var m_arrRootText = [];			// text of the root's moves, by position in the peek
	var m_arrReplyText = [];		// per root move, the texts of its replies (filled when a search ends)
	var m_arrChanged = [];			// pieces whose status changed in the last move
	var m_arrPromote = null;		// the codes waiting on a choice of promotion
	var m_intSelected = -1;
	var m_intHuman = 0;				// the side the person plays: 0 white, 1 black, -1 neither
	var m_intLastFrom = -1;
	var m_intLastTo = -1;
	var m_intPlyCount = 0;
	var m_intTaken = 0;				// moves that can be taken back
	var m_intTimer = 0;
	var m_intHoverMove = -1;		// the root move under the pointer in the slot grid
	var m_intHoverCell = -1;		// the nonoid cell to light
	var m_intLoggedHeld = 0;
	var m_intLoggedTenth = 0;
	var m_numStarted = 0;
	var m_numElapsed = 0;
	var m_strNodeBoard = '';
	var m_strNodeLine = '';
	var m_strNodeDigits = '';
	var m_strPeekSide = '';
	var m_arrValues = [];			// after each search: { intPly, intValue } with the value as white sees it
	var m_strRootPieces = '';		// the 16 pieces of the side searching, as letters, when the search began
	var m_objSize = { intBoard: 0, intWholeCell: 2, intZoomCell: 6, intSlotsW: 0, intSlotsH: 0, intPiecesW: 0, intPiecesH: 0, intNode: 0, intNonoidW: 0, intNonoidH: 0, intGraphW: 0, intGraphH: 0, intCauseH: 0 };
	var m_arrStatusNames = ['dead', 'pawn', 'jumped', 'knight', 'bishop', 'rook u', 'rook', 'queen', 'king u', 'king'];
	var m_arrDirNames = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW', 'stay'];
	var m_arrVerdictNames = ['loses material', 'even', 'wins material'];
	var m_arrANames = ['taken worth less', 'taken worth the same', 'taken worth more'];
	var m_arrBNames = ['square not attacked', 'square attacked but supported', 'square attacked more than supported'];
	var m_arrCNames = ['quiet', 'capture', 'promotion'];
	var m_arrTritNames = ['loses', 'even', 'wins'];
	var m_arrTritColours = ['#93342b', '#3c4654', '#2f7d45'];
	var m_strTreeTitle = 'Move slots: a ply is 9 x 9 x 9 x 9 = 6561 slots (piece, piece, direction, extent). Dark is ghost.';
	var m_strTreeNote = 'The 16 blocks that can be real, one per piece slot. In a block: across N NE E SE S SW W NW stay; down extent 0 (the jump), 1 to 7, 8. Grey: real, not scored yet. Red to green: worst to best so far, brighter as its subtree fills. White frame: best so far.';
	var m_strCauseTitle = 'Nonoid predictor: 9 candidates, each a nonoid of 9 replies x 9 follow-ups = 81 trits. The cuboid is 729 lines of play.';
	var m_strCauseNote = 'In a plane: their replies down (best first), my follow-ups across (best first). Red loses, grey even, green wins against where the game stands; dark is ghost. White frame: the plane chosen, the reply expected and the follow-up. The order face: row a, column b is a now and b next; a yellow frame is a pair whose order changes the outcome.';

	function addLog(strLine_a)
	{
		var objLog = element('.geLog');

		m_arrLog.push(strLine_a);
		if (m_arrLog.length > 400)
		{
			m_arrLog.splice(0, m_arrLog.length - 400);
		}
		objLog.textContent = m_arrLog.join('\n');
		objLog.scrollTop = objLog.scrollHeight;
	}

	// after any change of position: the legal moves, their verdicts, the status line, and whose turn it is
	function afterMove()
	{
		var arrCodes = m_objChess.moves();
		var intMove;
		var strText;
		var objJudge;
		var blnOver = false;
		var strResult = 'draw';

		m_arrLegal = [];
		for (intMove = 0; intMove < arrCodes.length; intMove++)
		{
			strText = m_objChess.moveText(arrCodes[intMove]);
			objJudge = m_objChess.judge(arrCodes[intMove]);
			m_arrLegal.push({
				intCode: arrCodes[intMove],
				strText: strText,
				intFrom: squareOf(strText.substr(0, 2)),
				intTo: squareOf(strText.substr(2, 2)),
				intCell: objJudge.intCell,
				intVerdict: objJudge.intVerdict
			});
		}
		m_intSelected = -1;
		m_arrPromote = null;
		element('.gePromote').style.visibility = 'hidden';

		if (m_arrLegal.length === 0)
		{
			blnOver = true;
			if (m_objChess.check())
			{
				strResult = sideName(m_objChess.side() ^ 1);
				addLog('checkmate: ' + strResult + ' wins');
			}
			else
			{
				addLog('stalemate: drawn');
			}
		}
		else if (repeats() >= 3)
		{
			blnOver = true;
			addLog('the position has come up 3 times: drawn');
		}
		else if (m_intPlyCount >= 400)
		{
			blnOver = true;
			addLog('400 plies: called a draw');
		}
		m_blnOver = blnOver;
		if (blnOver)
		{
			watchersTell('end', strResult);
		}
		setStatus();
		redraw();
		if (!blnOver && m_objChess.side() !== m_intHuman)
		{
			m_intTimer = window.setTimeout(engineMove, (m_intHuman < 0) ? ((m_objMatch !== null) ? 60 : 350) : 30);
		}
		else if (blnOver && m_objMatch !== null)
		{
			matchRecord(strResult);
		}
	}

	function build()
	{
		var strHtml = '';

		strHtml += '<div class="gsGrid">';
		strHtml += '<div class="gsPane">';
		strHtml += '<div class="gsBar">';
		strHtml += '<button class="gsButton geNew">New</button>';
		strHtml += '<button class="gsButton geUndo">Take back</button>';
		strHtml += '<button class="gsButton geSwap">Swap sides</button>';
		strHtml += '<button class="gsButton geAuto">Engine plays both</button>';
		strHtml += '<button class="gsButton geMatch">Match</button>';
		strHtml += '<label class="gsLabel">games <input class="gsInput geGames" type="number" min="1" max="1000" step="1" value="12"></label>';
		strHtml += '<label class="gsLabel">white by <select class="gsSelect geWhite">' + methodOptions() + '</select></label>';
		strHtml += '<label class="gsLabel">black by <select class="gsSelect geBlack">' + methodOptions() + '</select></label>';
		strHtml += '<label class="gsLabel">reader <select class="gsSelect geReader"><option value="careful" selected>careful</option><option value="expect">expect</option></select></label>';
		strHtml += '<label class="gsLabel">plies <select class="gsSelect gePlies"><option>1</option><option>2</option><option>3</option><option selected>4</option><option>5</option><option>6</option></select></label>';
		strHtml += '<label class="gsLabel">guard MB <select class="gsSelect geGuard"><option value="0">0</option><option value="0.05">0.05</option><option value="1" selected>1</option><option value="16">16</option><option value="64">64</option></select></label>';
		strHtml += '<label class="gsLabel">pace <select class="gsSelect gePace"><option value="slow">slow</option><option value="watch" selected>watch</option><option value="full">full speed</option></select></label>';
		strHtml += '<label class="gsLabel"><input type="checkbox" class="geCut"> verdict cut</label>';
		strHtml += '<label class="gsLabel"><input type="checkbox" class="geShuffle"> shuffle order</label>';
		strHtml += watcherControls();
		strHtml += '</div>';
		strHtml += '<div class="gsRow">';
		strHtml += '<div class="gsColumn geBoardColumn"><canvas class="gsBoard geBoard"></canvas>';
		strHtml += '<div class="gsStatus"><span class="geStatus"></span>';
		strHtml += '<span class="gsPromote gePromote">promote to ';
		strHtml += '<button class="gsButton gePromoteTo" data-extent="1">queen</button>';
		strHtml += '<button class="gsButton gePromoteTo" data-extent="3">rook</button>';
		strHtml += '<button class="gsButton gePromoteTo" data-extent="4">bishop</button>';
		strHtml += '<button class="gsButton gePromoteTo" data-extent="5">knight</button>';
		strHtml += '</span></div></div>';
		strHtml += '<div class="gsColumn gsGrow">';
		strHtml += '<div class="gsTitle">The node at work: a node is its address, replayed from the root</div>';
		strHtml += '<canvas class="gsCanvas geNode"></canvas><div class="gsInfo geNodeInfo"></div>';
		strHtml += '<div class="gsTitle gsGap">The capture nonoid: 3 x 3 x 3 verdicts, with the moves here counted into it</div>';
		strHtml += '<canvas class="gsCanvas geNonoid"></canvas>';
		strHtml += '</div>';
		strHtml += '</div>';
		strHtml += '</div>';

		strHtml += '<div class="gsPane">';
		strHtml += '<div class="gsTitle geSlotsTitle"></div>';
		strHtml += '<canvas class="gsCanvas geSlots"></canvas>';
		strHtml += '<div class="gsNote geSlotsNote"></div>';
		strHtml += '<div class="gsInfo geSlotInfo"></div>';
		strHtml += '</div>';

		strHtml += '<div class="gsPane">';
		strHtml += '<div class="gsTitle">Pieces are statuses: 32 slots, nothing is added or removed. Below: the analysis in numbers.</div>';
		strHtml += '<canvas class="gsCanvas gePieces"></canvas>';
		strHtml += '<div class="gsLevels geLevels"></div>';
		strHtml += '<canvas class="gsCanvas geGraph"></canvas>';
		strHtml += '</div>';

		strHtml += '<div class="gsPane">';
		strHtml += '<div class="gsTitle">Log</div>';
		strHtml += '<pre class="gsLog geLog"></pre>';
		strHtml += '</div>';
		strHtml += '</div>';

		document.getElementById(m_strRoot).innerHTML = strHtml;
	}

	function cancelSearch()
	{
		if (m_intTimer !== 0)
		{
			window.clearTimeout(m_intTimer);
			m_intTimer = 0;
		}
		if (m_blnThinking)
		{
			m_blnThinking = false;
			addLog('search abandoned');
		}
	}

	// the reply played against the replies the predictor expected
	function causeCheck(objMove_a)
	{
		var intRank = -1;
		var intIndex;

		for (intIndex = 0; intIndex < m_objPredicted.arrCodes.length; intIndex++)
		{
			if (m_objPredicted.arrCodes[intIndex] === objMove_a.intCode)
			{
				intRank = intIndex;
			}
		}
		m_intReplies++;
		if (intRank >= 0 && intRank === m_objPredicted.intExpected)
		{
			m_intHits++;
			addLog('prediction: ' + objMove_a.strText + ' is the reply that was expected');
		}
		else if (intRank >= 0)
		{
			m_intInBlock++;
			addLog('prediction: ' + objMove_a.strText + ' was in the block (reply ' + (intRank + 1) + ' of 9); ' + m_objPredicted.strExpected + ' was expected');
		}
		else
		{
			addLog('prediction: ' + objMove_a.strText + ' was not among the 9 replies; ' + m_objPredicted.strExpected + ' was expected');
		}
	}

	// the predictor's numbers: each plane as it fills, the cells, the stack, how the predictions have held
	function causeHtml()
	{
		var objState = m_objCauseState;
		var strHtml = '';
		var intX;
		var arrPlane;
		var intReal;
		var intWins;
		var intLosses;
		var numRate;

		strHtml += '<table class="gsTable"><tr><th class="gsCell">plane</th><th class="gsCell">candidate</th><th class="gsCell">real</th><th class="gsCell">wins</th><th class="gsCell">even</th><th class="gsCell">loses</th><th class="gsCell">worst case</th><th class="gsCell">outlook</th></tr>';
		for (intX = 0; intX < objState.arrX.length; intX++)
		{
			arrPlane = CuboidInstructions.PLANE(objState.arrCuboid, objState.objControl, 'x', intX);
			intReal = CuboidInstructions.FSUM(CuboidInstructions.PLANE(objState.arrPresent, objState.objControl, 'x', intX));
			intWins = CuboidInstructions.FCNT(arrPlane, 2);
			intLosses = CuboidInstructions.FCNT(arrPlane, 0);
			strHtml += '<tr><td class="gsCell' + ((intX === objState.intBest) ? ' gsGood' : '') + '">' + (intX + 1) + '</td><td class="gsCell' + ((intX === objState.intBest) ? ' gsGood' : '') + '">' + objState.arrX[intX].strText + '</td>';
			strHtml += '<td class="gsCell">' + intReal + '</td><td class="gsCell">' + intWins + '</td><td class="gsCell">' + (intReal - intWins - intLosses) + '</td><td class="gsCell">' + intLosses + '</td>';
			if (objState.intPhase === 5 && intX < objState.arrPlanes.length)
			{
				strHtml += '<td class="gsCell">' + m_arrTritNames[objState.arrPlanes[intX].intCareful] + '</td><td class="gsCell">' + ((objState.arrPlanes[intX].numExpect >= 0) ? '+' : '') + objState.arrPlanes[intX].numExpect.toFixed(2) + '</td>';
			}
			else
			{
				strHtml += '<td class="gsCell gsDim" colspan="2">filling</td>';
			}
			strHtml += '</tr>';
		}
		strHtml += '</table>';
		strHtml += '<div class="gsBarOuter"><div class="gsBarInner" style="width:' + Math.round(100 * objState.intRows / 81) + '%"></div></div>';
		strHtml += '<div class="gsLevelLine">rows ' + objState.intRows + ' of 81; cells ' + objState.intReal + ' real, ' + (objState.intRows * 9 - objState.intReal) + ' ghost so far, of 729</div>';
		numRate = (m_numElapsed > 0) ? (objState.intNodes / (m_numElapsed / 1000)) : 0;
		strHtml += '<div class="gsLevelLine">' + compact(objState.intNodes) + ' nodes under the cells, ' + (m_numElapsed / 1000).toFixed(2) + ' s, ' + compact(numRate) + ' nodes/s</div>';
		strHtml += '<div class="gsLevelLine">predictions on the stack: ' + m_objCause.stack().depth() + '; replies seen ' + m_intReplies + ': ' + m_intHits + ' as expected, ' + m_intInBlock + ' more in the block</div>';
		if (objState.intPhase === 5 && objState.intBest >= 0)
		{
			strHtml += '<div class="gsLevelLine gsGood">chosen: ' + causeLine(objState) + '</div>';
		}

		return strHtml;
	}

	// the line the prediction expects: my move, their reply, my follow-up
	function causeLine(objState_a)
	{
		var objPlane = objState_a.arrPlanes[objState_a.intBest];
		var strResult = objState_a.arrX[objState_a.intBest].strText;

		if (objPlane.intReply >= 0 && objPlane.intReply < objState_a.arrY[objState_a.intBest].length)
		{
			strResult += ', they ' + objState_a.arrY[objState_a.intBest][objPlane.intReply].strText;
			if (objPlane.intFollow >= 0 && objPlane.intFollow < objState_a.arrZ[objState_a.intBest][objPlane.intReply].length)
			{
				strResult += ', then ' + objState_a.arrZ[objState_a.intBest][objPlane.intReply][objPlane.intFollow].strText;
			}
		}

		return strResult + ' (worst case ' + m_arrTritNames[objPlane.intCareful] + ', outlook ' + ((objPlane.numExpect >= 0) ? '+' : '') + objPlane.numExpect.toFixed(2) + ')';
	}

	function causeReset()
	{
		m_objCause.forget(0);
		m_objCauseState = null;
		m_objPredicted = null;
		m_objNextPredicted = null;
		m_intReplies = 0;
		m_intHits = 0;
		m_intInBlock = 0;
	}

	// the nonoid predictor: start a prediction
	function causeStart()
	{
		var strReader = element('.geReader').value;

		m_objCauseState = m_objCause.start({ strReader: strReader, intPly: m_intPlyCount });
		m_blnThinking = true;
		m_intCauseLogged = 0;
		m_intHoverX = -1;
		m_numStarted = new Date().getTime();
		m_strPeekSide = sideName(m_objChess.side());
		addLog('');
		addLog(m_strPeekSide + ' predicts: a 9 x 9 x 9 cuboid, reader ' + strReader + ', 2 plies of tree under each cell');
		setStatus();
		m_intTimer = window.setTimeout(causeTick, 0);
	}

	// one slice of the prediction, then the screen, then the next slice
	function causeTick()
	{
		var objState = m_objCauseState;
		var objPace = pace();
		var blnDone;
		var intX;
		var intDigit;
		var arrPlane;
		var objMove = null;
		var intMove;
		var objPlane;
		var arrCodes;
		var strLine;

		m_intTimer = 0;
		blnDone = m_objCause.step(objPace.intWork);
		m_numElapsed = new Date().getTime() - m_numStarted;

		if (m_intCauseLogged === 0 && objState.arrX.length > 0)
		{
			strLine = '  candidates:';
			for (intX = 0; intX < objState.arrX.length; intX++)
			{
				strLine += ' ' + objState.arrX[intX].strText;
			}
			addLog(strLine);
			m_intCauseLogged = 1;
		}
		// each plane as it is filled: a nonoid of 81
		while (m_intCauseLogged >= 1 && m_intCauseLogged <= objState.arrX.length && objState.intPhase >= 2 && objState.intRows >= m_intCauseLogged * 9)
		{
			intX = m_intCauseLogged - 1;
			arrPlane = CuboidInstructions.PLANE(objState.arrCuboid, objState.objControl, 'x', intX);
			addLog('  plane ' + (intX + 1) + ' ' + objState.arrX[intX].strText + ': ' + CuboidInstructions.FSUM(CuboidInstructions.PLANE(objState.arrPresent, objState.objControl, 'x', intX)) + ' real of 81, ' + CuboidInstructions.FCNT(arrPlane, 2) + ' win, ' + CuboidInstructions.FCNT(arrPlane, 0) + ' lose');
			m_intCauseLogged++;
		}

		if (objState.arrAddress !== null)
		{
			m_strNodeBoard = m_objChess.boardAt(objState.arrAddress);
			m_strNodeLine = m_objChess.lineText(objState.arrAddress).join(' ');
			m_strNodeDigits = '';
			for (intDigit = 0; intDigit < objState.arrAddress.length; intDigit++)
			{
				m_strNodeDigits += ((intDigit > 0) ? '  /  ' : '') + digits(objState.arrAddress[intDigit]);
			}
		}

		if (blnDone)
		{
			m_blnThinking = false;
			addLog('  read from the faces: ' + compact(objState.intNodes) + ' nodes, ' + (m_numElapsed / 1000).toFixed(2) + ' s');
			addLog('  cause strength: my choice ' + objState.arrStrength[0] + '%, their reply ' + objState.arrStrength[1] + '%, my follow-up ' + objState.arrStrength[2] + '%');
			for (intMove = 0; intMove < objState.arrPairs.length && intMove < 4; intMove++)
			{
				addLog('  order matters: ' + objState.arrX[objState.arrPairs[intMove].intA].strText + ' then ' + objState.arrX[objState.arrPairs[intMove].intB].strText + ' ' + m_arrTritNames[objState.arrPairs[intMove].intAB] + '; the other way round ' + m_arrTritNames[objState.arrPairs[intMove].intBA]);
			}
			if (objState.arrPairs.length > 4)
			{
				addLog('  and ' + (objState.arrPairs.length - 4) + ' more pairs whose order matters');
			}
			if (objState.intBest >= 0)
			{
				objPlane = objState.arrPlanes[objState.intBest];
				addLog('  chosen: ' + causeLine(objState));
				m_arrValues.push({ intPly: m_intPlyCount, intValue: (m_objChess.side() === 0) ? objPlane.intCarefulRaw : -objPlane.intCarefulRaw, blnWhite: (m_objChess.side() === 0) });
				arrCodes = [];
				for (intMove = 0; intMove < objState.arrY[objState.intBest].length; intMove++)
				{
					arrCodes.push(objState.arrY[objState.intBest][intMove].intCode);
				}
				if (arrCodes.length > 0 && objPlane.intReply >= 0)
				{
					m_objNextPredicted = { intPly: m_intPlyCount + 1, arrCodes: arrCodes, intExpected: objPlane.intReply, strExpected: objState.arrY[objState.intBest][objPlane.intReply].strText };
				}
				for (intMove = 0; intMove < m_arrLegal.length; intMove++)
				{
					if (m_arrLegal[intMove].intCode === objState.intMove)
					{
						objMove = m_arrLegal[intMove];
					}
				}
			}
			redraw();
			if (objMove !== null)
			{
				play(objMove);
			}
		}
		else
		{
			drawSlots();
			drawNode();
			showLevels();
			m_intTimer = window.setTimeout(causeTick, objPace.intWait);
		}
	}

	// a count for reading: 12,345 or 2.8e11
	function compact(numValue_a)
	{
		var strResult;
		var strDigits;
		var intIndex;

		if (numValue_a >= 1e12)
		{
			strResult = numValue_a.toExponential(1).replace('+', '');
		}
		else
		{
			strDigits = '' + Math.round(numValue_a);
			strResult = '';
			for (intIndex = 0; intIndex < strDigits.length; intIndex++)
			{
				if (intIndex > 0 && ((strDigits.length - intIndex) % 3) === 0)
				{
					strResult += ',';
				}
				strResult += strDigits.charAt(intIndex);
			}
		}

		return strResult;
	}

	// the four base-9 digits of a code
	function digits(intCode_a)
	{
		var intPiece = Math.floor(intCode_a / 81);

		return Math.floor(intPiece / 9) + ' ' + (intPiece % 9) + ' | ' + (Math.floor(intCode_a / 9) % 9) + ' | ' + (intCode_a % 9);
	}

	function drawBoard()
	{
		var objCanvas = element('.geBoard');
		var objContext = fit(objCanvas, m_objSize.intBoard, m_objSize.intBoard);
		var numCell = m_objSize.intBoard / 8;
		var strBoard = m_objChess.boardAt([]);
		var blnFlip = (m_intHuman === 1);
		var intSquare;
		var intFile;
		var intRank;
		var intX;
		var intY;
		var intMove;
		var strLetter;
		var blnTarget;

		for (intSquare = 0; intSquare < 64; intSquare++)
		{
			intFile = intSquare & 7;
			intRank = intSquare >> 3;
			intX = (blnFlip ? (7 - intFile) : intFile) * numCell;
			intY = (blnFlip ? intRank : (7 - intRank)) * numCell;
			objContext.fillStyle = (((intFile + intRank) & 1) === 0) ? '#6f8a6b' : '#d8dcc6';
			objContext.fillRect(intX, intY, numCell, numCell);
			if (intSquare === m_intLastFrom || intSquare === m_intLastTo)
			{
				objContext.fillStyle = 'rgba(232, 196, 64, 0.45)';
				objContext.fillRect(intX, intY, numCell, numCell);
			}
			if (intSquare === m_intSelected)
			{
				objContext.fillStyle = 'rgba(64, 160, 232, 0.55)';
				objContext.fillRect(intX, intY, numCell, numCell);
			}
			strLetter = strBoard.charAt((7 - intRank) * 8 + intFile);
			if (strLetter !== '.')
			{
				if ((strLetter === 'K' && m_objChess.side() === 0 || strLetter === 'k' && m_objChess.side() === 1) && m_objChess.check())
				{
					objContext.fillStyle = 'rgba(214, 60, 48, 0.6)';
					objContext.fillRect(intX, intY, numCell, numCell);
				}
				drawPiece(objContext, strLetter.toLowerCase(), strLetter !== strLetter.toLowerCase(), intX, intY, numCell);
			}
			if (m_intSelected >= 0)
			{
				blnTarget = false;
				for (intMove = 0; intMove < m_arrLegal.length; intMove++)
				{
					if (m_arrLegal[intMove].intFrom === m_intSelected && m_arrLegal[intMove].intTo === intSquare)
					{
						blnTarget = true;
					}
				}
				if (blnTarget)
				{
					objContext.fillStyle = 'rgba(32, 96, 168, 0.75)';
					objContext.beginPath();
					objContext.arc(intX + numCell / 2, intY + numCell / 2, numCell * 0.14, 0, Math.PI * 2);
					objContext.fill();
				}
			}
		}

		objContext.fillStyle = 'rgba(20, 24, 30, 0.7)';
		objContext.font = Math.max(8, Math.floor(numCell * 0.2)) + 'px sans-serif';
		objContext.textBaseline = 'alphabetic';
		for (intFile = 0; intFile < 8; intFile++)
		{
			objContext.fillText(String.fromCharCode(97 + (blnFlip ? (7 - intFile) : intFile)), intFile * numCell + 2, m_objSize.intBoard - 2);
			objContext.fillText(String.fromCharCode(49 + (blnFlip ? intFile : (7 - intFile))), 2, intFile * numCell + numCell * 0.22);
		}
	}

	// the cuboid as its 9 x planes, the order face, and the strength of each axis as a cause
	function drawCause(objContext_a)
	{
		var objState = m_objCauseState;
		var intWidth = m_objSize.intSlotsW;
		var intHeight = m_objSize.intCauseH;
		var intCell = Math.max(3, Math.floor(Math.min((intHeight - 3 * 18 - 6) / 27, (intWidth * 0.62 - 40) / 27)));
		var intStepX = intCell * 9 + 12;
		var intStepY = intCell * 9 + 18;
		var intRight = 4 + intStepX * 3 + 10;
		var intOrderCell = Math.max(3, Math.min(intCell + 3, Math.floor((intWidth - intRight - 8) / 9), Math.floor((intHeight - 150) / 9)));
		var arrAxisNames = ['my choice', 'their reply', 'my follow-up'];
		var intX;
		var intY;
		var intZ;
		var intLeft;
		var intTop;
		var intValue;
		var objPlane;
		var strLabel;
		var intAxis;
		var intBarY;
		var intBarW;

		element('.geSlotsTitle').textContent = m_strCauseTitle;
		element('.geSlotsNote').textContent = m_strCauseNote;
		m_objCauseLayout = { intCell: intCell, intStepX: intStepX, intStepY: intStepY };
		objContext_a.fillStyle = '#0e1116';
		objContext_a.fillRect(0, 0, intWidth, intHeight);
		objContext_a.textBaseline = 'alphabetic';
		objContext_a.textAlign = 'left';

		for (intX = 0; intX < 9; intX++)
		{
			intLeft = 4 + (intX % 3) * intStepX;
			intTop = 16 + Math.floor(intX / 3) * intStepY;
			strLabel = (intX + 1) + ' ';
			if (intX < objState.arrX.length)
			{
				strLabel += objState.arrX[intX].strText;
				if (objState.intPhase === 5 && intX < objState.arrPlanes.length)
				{
					objPlane = objState.arrPlanes[intX];
					strLabel += ' ' + m_arrTritNames[objPlane.intCareful] + ' ' + ((objPlane.numExpect >= 0) ? '+' : '') + objPlane.numExpect.toFixed(2);
				}
			}
			else
			{
				strLabel += 'ghost';
			}
			objContext_a.fillStyle = (intX === objState.intBest) ? '#ffffff' : '#9aa7b8';
			objContext_a.font = Math.max(9, Math.min(12, intCell + 1)) + 'px sans-serif';
			objContext_a.fillText(strLabel, intLeft, intTop - 4);
			for (intY = 0; intY < 9; intY++)
			{
				for (intZ = 0; intZ < 9; intZ++)
				{
					if (readCuboid(objState.arrPresent, 9, intX, intY, intZ) === 1)
					{
						intValue = readCuboid(objState.arrCuboid, 9, intX, intY, intZ);
						objContext_a.fillStyle = m_arrTritColours[intValue];
					}
					else
					{
						objContext_a.fillStyle = (objState.intPhase >= 3 || (objState.intPhase === 2 && intX * 9 + intY < objState.intRows)) ? '#0a0c10' : '#1a212b';
					}
					objContext_a.fillRect(intLeft + intZ * intCell, intTop + intY * intCell, intCell - 1, intCell - 1);
				}
			}
			if (intX === objState.intBest && objState.intPhase === 5)
			{
				objPlane = objState.arrPlanes[intX];
				objContext_a.strokeStyle = '#ffffff';
				objContext_a.lineWidth = 1;
				objContext_a.strokeRect(intLeft - 2.5, intTop - 2.5, intCell * 9 + 4, intCell * 9 + 4);
				if (objPlane.intReply >= 0)
				{
					objContext_a.strokeRect(intLeft - 0.5, intTop + objPlane.intReply * intCell - 0.5, intCell * 9, intCell);
					if (objPlane.intFollow >= 0)
					{
						objContext_a.lineWidth = 2;
						objContext_a.strokeRect(intLeft + objPlane.intFollow * intCell, intTop + objPlane.intReply * intCell, intCell - 1, intCell - 1);
					}
				}
			}
			if (intX === m_intHoverX && m_intHoverY >= 0)
			{
				objContext_a.strokeStyle = '#40e0e0';
				objContext_a.lineWidth = 1;
				objContext_a.strokeRect(intLeft + m_intHoverZ * intCell - 0.5, intTop + m_intHoverY * intCell - 0.5, intCell, intCell);
			}
		}

		// the order face
		objContext_a.fillStyle = '#9aa7b8';
		objContext_a.font = '12px sans-serif';
		objContext_a.fillText('order face: a now (down), b next (across)', intRight, 12);
		for (intY = 0; intY < 9; intY++)
		{
			for (intZ = 0; intZ < 9; intZ++)
			{
				objContext_a.fillStyle = (objState.arrOrderPresent[intY][intZ] === 1) ? m_arrTritColours[objState.arrOrder[intY][intZ]] : '#0a0c10';
				objContext_a.fillRect(intRight + intZ * intOrderCell, 16 + intY * intOrderCell, intOrderCell - 1, intOrderCell - 1);
				if (objState.arrOrderBoth !== null && objState.arrOrderBoth[intY][intZ] === 1 && objState.arrOrderDiffer[intY][intZ] !== 0)
				{
					objContext_a.strokeStyle = '#e0b341';
					objContext_a.lineWidth = 1;
					objContext_a.strokeRect(intRight + intZ * intOrderCell + 0.5, 16 + intY * intOrderCell + 0.5, intOrderCell - 2, intOrderCell - 2);
				}
			}
		}

		// each axis as a cause
		intBarY = 16 + intOrderCell * 9 + 22;
		intBarW = Math.max(40, Math.min(220, intWidth - intRight - 130));
		objContext_a.fillStyle = '#9aa7b8';
		objContext_a.fillText('how much each choice causes the outcome', intRight, intBarY - 6);
		for (intAxis = 0; intAxis < 3; intAxis++)
		{
			objContext_a.fillStyle = '#c9d2de';
			objContext_a.fillText(arrAxisNames[intAxis], intRight, intBarY + 12 + intAxis * 20);
			objContext_a.fillStyle = '#1c222b';
			objContext_a.fillRect(intRight + 84, intBarY + 3 + intAxis * 20, intBarW, 10);
			objContext_a.fillStyle = '#40a0e8';
			objContext_a.fillRect(intRight + 84, intBarY + 3 + intAxis * 20, Math.round(intBarW * objState.arrStrength[intAxis] / 100), 10);
			objContext_a.fillStyle = '#c9d2de';
			objContext_a.fillText(objState.arrStrength[intAxis] + '%', intRight + 90 + intBarW, intBarY + 12 + intAxis * 20);
		}
	}

	// the value of the game for white after each search, ply by ply
	function drawGraph()
	{
		var objCanvas = element('.geGraph');
		var objContext;
		var numMid = m_objSize.intGraphH / 2;
		var numStep;
		var intIndex;
		var numY;

		objCanvas.style.display = (m_objSize.intGraphH > 0) ? 'block' : 'none';
		if (m_objSize.intGraphH > 0)
		{
			objContext = fit(objCanvas, m_objSize.intGraphW, m_objSize.intGraphH);
			objContext.fillStyle = '#12161c';
			objContext.fillRect(0, 0, m_objSize.intGraphW, m_objSize.intGraphH);
			objContext.strokeStyle = '#2a3442';
			objContext.lineWidth = 1;
			objContext.beginPath();
			objContext.moveTo(0, numMid + 0.5);
			objContext.lineTo(m_objSize.intGraphW, numMid + 0.5);
			objContext.stroke();
			objContext.fillStyle = '#7d8a9b';
			objContext.font = '11px sans-serif';
			objContext.textBaseline = 'alphabetic';
			objContext.textAlign = 'left';
			objContext.fillText('value for white after each search (up is good for white; the scale is +/- 10 pawns)', 4, 12);
			if (m_arrValues.length > 0)
			{
				numStep = Math.min(24, (m_objSize.intGraphW - 8) / Math.max(1, m_arrValues.length));
				objContext.strokeStyle = '#6fd08a';
				objContext.lineWidth = 1.5;
				objContext.beginPath();
				for (intIndex = 0; intIndex < m_arrValues.length; intIndex++)
				{
					numY = numMid - Math.max(-1000, Math.min(1000, m_arrValues[intIndex].intValue)) / 1000 * (numMid - 4);
					if (intIndex === 0)
					{
						objContext.moveTo(4 + numStep / 2, numY);
					}
					else
					{
						objContext.lineTo(4 + intIndex * numStep + numStep / 2, numY);
					}
				}
				objContext.stroke();
				for (intIndex = 0; intIndex < m_arrValues.length; intIndex++)
				{
					numY = numMid - Math.max(-1000, Math.min(1000, m_arrValues[intIndex].intValue)) / 1000 * (numMid - 4);
					objContext.fillStyle = m_arrValues[intIndex].blnWhite ? '#f4f1e6' : '#8a94a3';
					objContext.fillRect(4 + intIndex * numStep + numStep / 2 - 1.5, numY - 1.5, 3, 3);
				}
			}
		}
	}

	// the position of the node the search last scored, small, with its address
	function drawNode()
	{
		var objCanvas = element('.geNode');
		var objContext = fit(objCanvas, m_objSize.intNode, m_objSize.intNode);
		var numCell = m_objSize.intNode / 8;
		var intSquare;
		var intFile;
		var intRow;
		var strLetter;

		for (intSquare = 0; intSquare < 64; intSquare++)
		{
			intFile = intSquare & 7;
			intRow = intSquare >> 3;
			objContext.fillStyle = (((intFile + intRow) & 1) === 0) ? '#aab59c' : '#59705a';
			objContext.fillRect(intFile * numCell, intRow * numCell, numCell, numCell);
			if (m_strNodeBoard.length === 64)
			{
				strLetter = m_strNodeBoard.charAt(intSquare);
				if (strLetter !== '.')
				{
					drawPiece(objContext, strLetter.toLowerCase(), strLetter !== strLetter.toLowerCase(), intFile * numCell, intRow * numCell, numCell);
				}
			}
		}
		element('.geNodeInfo').textContent = (m_strNodeBoard.length === 64) ? ('node at work: ' + m_strNodeLine + '\naddress: ' + m_strNodeDigits) : 'node at work: none yet';
	}

	// the capture nonoid as its three planes, with how many of the moves here fall in each cell
	function drawNonoid()
	{
		var objCanvas = element('.geNonoid');
		var objContext = fit(objCanvas, m_objSize.intNonoidW, m_objSize.intNonoidH);
		var numCell = Math.max(8, Math.floor(Math.min((m_objSize.intNonoidW - 12) / 10.2, (m_objSize.intNonoidH - 4) / 6.4)));
		var numFont = Math.max(8, Math.min(13, Math.floor(numCell * 0.42)));
		var numText = Math.max(9, Math.floor(numCell * 0.42));
		var arrCounts = [];
		var intCell;
		var intA;
		var intB;
		var intC;
		var intX;
		var intY;
		var intMove;
		var intVerdict;
		var intHits;

		for (intCell = 0; intCell < 27; intCell++)
		{
			arrCounts.push(0);
		}
		for (intMove = 0; intMove < m_arrLegal.length; intMove++)
		{
			arrCounts[m_arrLegal[intMove].intCell]++;
		}

		objContext.fillStyle = '#0e1116';
		objContext.fillRect(0, 0, m_objSize.intNonoidW, m_objSize.intNonoidH);
		objContext.font = numFont + 'px sans-serif';
		objContext.textBaseline = 'middle';
		for (intC = 0; intC < 3; intC++)
		{
			objContext.fillStyle = '#9aa7b8';
			objContext.font = numFont + 'px sans-serif';
			objContext.textAlign = 'center';
			objContext.fillText(m_arrCNames[intC], 4 + intC * numCell * 3.4 + numCell * 1.5, numFont);
			for (intB = 0; intB < 3; intB++)
			{
				for (intA = 0; intA < 3; intA++)
				{
					intCell = intA * 9 + intB * 3 + intC;
					intVerdict = m_objChess.verdict[intCell];
					intX = 4 + intC * numCell * 3.4 + intA * numCell;
					intY = numFont * 2 + intB * numCell;
					objContext.fillStyle = (intVerdict > 0) ? '#2f7d45' : ((intVerdict < 0) ? '#93342b' : '#3c4654');
					objContext.fillRect(intX, intY, numCell - 1, numCell - 1);
					intHits = m_objChess.hits[intCell];
					if (arrCounts[intCell] > 0 || intHits > 0)
					{
						objContext.fillStyle = '#eef2f6';
						objContext.font = numText + 'px sans-serif';
						objContext.fillText((intHits > 0) ? compact(intHits) : ('' + arrCounts[intCell]), intX + (numCell - 1) / 2, intY + (numCell - 1) / 2);
					}
					if (intCell === m_intHoverCell)
					{
						objContext.strokeStyle = '#ffffff';
						objContext.lineWidth = 2;
						objContext.strokeRect(intX + 1, intY + 1, numCell - 3, numCell - 3);
					}
				}
			}
		}
		objContext.fillStyle = '#7d8a9b';
		objContext.font = numFont + 'px sans-serif';
		objContext.textAlign = 'left';
		objContext.fillText('across: taken worth less / same / more', 4, numFont * 2 + numCell * 3 + numFont);
		objContext.fillText('down: safe / supported / outnumbered', 4, numFont * 2 + numCell * 3 + numFont * 2.4);
		objContext.fillText('green wins, grey even, red loses', 4, numFont * 2 + numCell * 3 + numFont * 3.8);
	}

	// a simple piece in a square cell: strType_a is p n b r q k
	function drawPiece(objContext_a, strType_a, blnWhite_a, numX_a, numY_a, numSize_a)
	{
		var arrShape = null;
		var arrBalls = [];
		var intPoint;

		function polygon(arrPoints_a)
		{
			var intIndex;

			objContext_a.beginPath();
			objContext_a.moveTo(numX_a + arrPoints_a[0] * numSize_a, numY_a + arrPoints_a[1] * numSize_a);
			for (intIndex = 2; intIndex < arrPoints_a.length; intIndex += 2)
			{
				objContext_a.lineTo(numX_a + arrPoints_a[intIndex] * numSize_a, numY_a + arrPoints_a[intIndex + 1] * numSize_a);
			}
			objContext_a.closePath();
			objContext_a.fill();
			objContext_a.stroke();
		}

		function ball(numCx_a, numCy_a, numR_a)
		{
			objContext_a.beginPath();
			objContext_a.arc(numX_a + numCx_a * numSize_a, numY_a + numCy_a * numSize_a, numR_a * numSize_a, 0, Math.PI * 2);
			objContext_a.fill();
			objContext_a.stroke();
		}

		objContext_a.fillStyle = blnWhite_a ? '#f4f1e6' : '#22252c';
		objContext_a.strokeStyle = blnWhite_a ? '#22252c' : '#e2ded0';
		objContext_a.lineWidth = Math.max(1, numSize_a * 0.035);
		objContext_a.lineJoin = 'round';

		if (strType_a === 'p')
		{
			arrShape = [0.39, 0.5, 0.61, 0.5, 0.69, 0.8, 0.31, 0.8];
			arrBalls = [0.5, 0.37, 0.13];
		}
		else if (strType_a === 'r')
		{
			arrShape = [0.27, 0.18, 0.37, 0.18, 0.37, 0.27, 0.45, 0.27, 0.45, 0.18, 0.55, 0.18, 0.55, 0.27, 0.63, 0.27, 0.63, 0.18, 0.73, 0.18, 0.73, 0.4, 0.66, 0.4, 0.68, 0.8, 0.32, 0.8, 0.34, 0.4, 0.27, 0.4];
		}
		else if (strType_a === 'n')
		{
			arrShape = [0.3, 0.8, 0.36, 0.56, 0.22, 0.5, 0.26, 0.38, 0.44, 0.2, 0.46, 0.1, 0.56, 0.18, 0.7, 0.3, 0.76, 0.52, 0.72, 0.8];
		}
		else if (strType_a === 'b')
		{
			arrShape = [0.5, 0.18, 0.6, 0.3, 0.66, 0.46, 0.6, 0.62, 0.66, 0.8, 0.34, 0.8, 0.4, 0.62, 0.34, 0.46, 0.4, 0.3];
			arrBalls = [0.5, 0.13, 0.05];
		}
		else if (strType_a === 'q')
		{
			arrShape = [0.3, 0.8, 0.2, 0.3, 0.35, 0.52, 0.5, 0.22, 0.65, 0.52, 0.8, 0.3, 0.7, 0.8];
			arrBalls = [0.2, 0.26, 0.05, 0.5, 0.18, 0.05, 0.8, 0.26, 0.05];
		}
		else
		{
			arrShape = [0.3, 0.8, 0.26, 0.5, 0.34, 0.38, 0.45, 0.36, 0.45, 0.26, 0.37, 0.26, 0.37, 0.17, 0.45, 0.17, 0.45, 0.09, 0.55, 0.09, 0.55, 0.17, 0.63, 0.17, 0.63, 0.26, 0.55, 0.26, 0.55, 0.36, 0.66, 0.38, 0.74, 0.5, 0.7, 0.8];
		}
		polygon(arrShape);
		for (intPoint = 0; intPoint < arrBalls.length; intPoint += 3)
		{
			ball(arrBalls[intPoint], arrBalls[intPoint + 1], arrBalls[intPoint + 2]);
		}
		polygon([0.24, 0.8, 0.76, 0.8, 0.76, 0.89, 0.24, 0.89]);
	}

	// the 32 piece slots: what each is now, and which changed in the last move
	function drawPieces()
	{
		var objCanvas = element('.gePieces');
		var objContext = fit(objCanvas, m_objSize.intPiecesW, m_objSize.intPiecesH);
		var numCellW = m_objSize.intPiecesW / 8;
		var numCellH = m_objSize.intPiecesH / 4;
		var numGlyph = numCellH - 4;
		var numFont = Math.max(9, Math.min(12, Math.floor(numCellH * 0.45)));
		var strLetters = '?ppnbrrqkk';
		var intPiece;
		var intX;
		var intY;
		var objPiece;
		var blnChanged;
		var intIndex;
		var intSize;
		var strLabel;

		objContext.fillStyle = '#0e1116';
		objContext.fillRect(0, 0, m_objSize.intPiecesW, m_objSize.intPiecesH);
		objContext.font = numFont + 'px sans-serif';
		objContext.textBaseline = 'middle';
		objContext.textAlign = 'left';
		for (intPiece = 0; intPiece < 32; intPiece++)
		{
			objPiece = m_objChess.piece(intPiece);
			intX = (intPiece & 7) * numCellW;
			intY = (intPiece >> 3) * numCellH;
			blnChanged = false;
			for (intIndex = 0; intIndex < m_arrChanged.length; intIndex++)
			{
				if (m_arrChanged[intIndex] === intPiece)
				{
					blnChanged = true;
				}
			}
			objContext.fillStyle = blnChanged ? '#4a3d14' : ((objPiece.intStatus === 0) ? '#12151a' : '#1c222b');
			objContext.fillRect(intX + 1, intY + 1, numCellW - 2, numCellH - 2);
			if (blnChanged)
			{
				objContext.strokeStyle = '#e0b341';
				objContext.lineWidth = 1;
				objContext.strokeRect(intX + 1.5, intY + 1.5, numCellW - 3, numCellH - 3);
			}
			if (objPiece.intStatus !== 0)
			{
				drawPiece(objContext, strLetters.charAt(objPiece.intStatus), intPiece < 16, intX + 2, intY + 2, numGlyph);
			}
			strLabel = '#' + intPiece + ' ' + m_arrStatusNames[objPiece.intStatus] + ((objPiece.intStatus === 0) ? '' : (' ' + squareText(objPiece.intSquare)));
			intSize = numFont;
			objContext.font = intSize + 'px sans-serif';
			while (intSize > 7 && objContext.measureText(strLabel).width > numCellW - numGlyph - 8)
			{
				intSize--;
				objContext.font = intSize + 'px sans-serif';
			}
			objContext.fillStyle = (objPiece.intStatus === 0) ? '#5a6472' : '#dfe6ee';
			objContext.fillText(strLabel, intX + numGlyph + 5, intY + numCellH / 2);
		}
	}

	// one grid of move slots. intBlocksAcross_a 9 draws the whole ply (81 piece blocks, 65 of them always
	// ghost); 4 draws the 16 blocks that can be real, enlarged. In a block: direction across, extent down.
	function drawSlotGrid(objContext_a, intX_a, intY_a, intCell_a, intBlocksAcross_a, objMoves_a, strTitle_a, intHover_a, intMarkPiece_a, strPieces_a)
	{
		var intStep = intCell_a * 9 + ((intBlocksAcross_a === 9) ? 1 : 3);
		var intBlocks = (intBlocksAcross_a === 9) ? 81 : 16;
		var numLow = 0;
		var numHigh = 0;
		var blnAny = false;
		var intMove;
		var intCode;
		var intPiece;
		var intBlockX;
		var intBlockY;
		var intX;
		var intY;
		var numValue;
		var numT;
		var numShare;
		var strLetter;

		objContext_a.fillStyle = '#c9d2de';
		objContext_a.font = '12px sans-serif';
		objContext_a.textBaseline = 'alphabetic';
		objContext_a.textAlign = 'left';
		objContext_a.fillText(strTitle_a, intX_a, intY_a - 6);

		for (intPiece = 0; intPiece < intBlocks; intPiece++)
		{
			intBlockX = intX_a + (intPiece % intBlocksAcross_a) * intStep;
			intBlockY = intY_a + Math.floor(intPiece / intBlocksAcross_a) * intStep;
			objContext_a.fillStyle = (intPiece < 16) ? '#161c25' : '#07090c';
			objContext_a.fillRect(intBlockX, intBlockY, intCell_a * 9, intCell_a * 9);
			if (intBlocksAcross_a === 4)
			{
				// the piece the block belongs to, faint, and its slot number
				if (strPieces_a.length === 16)
				{
					strLetter = strPieces_a.charAt(intPiece);
					if (strLetter !== '.')
					{
						objContext_a.globalAlpha = 0.16;
						drawPiece(objContext_a, strLetter.toLowerCase(), strLetter !== strLetter.toLowerCase(), intBlockX, intBlockY, intCell_a * 9);
						objContext_a.globalAlpha = 1;
					}
				}
				objContext_a.fillStyle = '#4d5a6b';
				objContext_a.font = Math.max(8, intCell_a + 1) + 'px sans-serif';
				objContext_a.fillText('' + intPiece, intBlockX + 2, intBlockY + intCell_a * 9 - 2);
			}
			if (intPiece === intMarkPiece_a)
			{
				objContext_a.strokeStyle = '#40a0e8';
				objContext_a.lineWidth = 1;
				objContext_a.strokeRect(intBlockX - 0.5, intBlockY - 0.5, intCell_a * 9 + 1, intCell_a * 9 + 1);
			}
		}

		if (objMoves_a !== null)
		{
			for (intMove = 0; intMove < objMoves_a.arrCodes.length; intMove++)
			{
				if (objMoves_a.arrKnown[intMove] !== 0)
				{
					numValue = Math.max(-1500, Math.min(1500, objMoves_a.arrValues[intMove]));
					if (!blnAny || numValue < numLow)
					{
						numLow = numValue;
					}
					if (!blnAny || numValue > numHigh)
					{
						numHigh = numValue;
					}
					blnAny = true;
				}
			}
			for (intMove = 0; intMove < objMoves_a.arrCodes.length; intMove++)
			{
				intCode = objMoves_a.arrCodes[intMove];
				intPiece = Math.floor(intCode / 81);
				intX = intX_a + (intPiece % intBlocksAcross_a) * intStep + (Math.floor(intCode / 9) % 9) * intCell_a;
				intY = intY_a + Math.floor(intPiece / intBlocksAcross_a) * intStep + (intCode % 9) * intCell_a;
				if (objMoves_a.arrKnown[intMove] === 0)
				{
					objContext_a.fillStyle = '#56657a';
				}
				else
				{
					numValue = Math.max(-1500, Math.min(1500, objMoves_a.arrValues[intMove]));
					numT = (numHigh > numLow) ? ((numValue - numLow) / (numHigh - numLow)) : 1;
					numShare = (objMoves_a.arrTotal[intMove] > 0) ? (objMoves_a.arrDone[intMove] / objMoves_a.arrTotal[intMove]) : 1;
					objContext_a.fillStyle = scoreColour(numT, 0.4 + 0.6 * numShare);
				}
				objContext_a.fillRect(intX, intY, intCell_a - ((intCell_a > 4) ? 1 : 0), intCell_a - ((intCell_a > 4) ? 1 : 0));
				if (intMove === objMoves_a.intBest)
				{
					objContext_a.strokeStyle = '#ffffff';
					objContext_a.lineWidth = 1;
					objContext_a.strokeRect(intX - 1.5, intY - 1.5, intCell_a + 2, intCell_a + 2);
				}
				if (intMove === intHover_a)
				{
					objContext_a.strokeStyle = '#40e0e0';
					objContext_a.lineWidth = 1;
					objContext_a.strokeRect(intX - 2.5, intY - 2.5, intCell_a + 4, intCell_a + 4);
				}
			}
		}
	}

	function drawSlots()
	{
		var objCanvas = element('.geSlots');
		var objContext = fit(objCanvas, m_objSize.intSlotsW, ((m_strShown === 'cause' && m_objCauseState !== null) || pluginShown()) ? m_objSize.intCauseH : m_objSize.intSlotsH);

		if (m_strShown === 'cause' && m_objCauseState !== null)
		{
			drawCause(objContext);
		}
		else if (pluginShown())
		{
			element('.geSlotsTitle').textContent = m_objPluginMethod.strTitle + ((m_objPluginMethod.strNote !== undefined) ? (': ' + m_objPluginMethod.strNote) : '');
			element('.geSlotsNote').textContent = '';
			if (m_objPlugin.draw !== undefined)
			{
				m_objPlugin.draw(objContext, m_objSize.intSlotsW, m_objSize.intCauseH);
			}
			else
			{
				objContext.fillStyle = '#0e1116';
				objContext.fillRect(0, 0, m_objSize.intSlotsW, m_objSize.intCauseH);
			}
		}
		else
		{
			drawSlotsTree(objContext);
		}
	}

	function drawSlotsTree(objContext_a)
	{
		var intWhole = m_objSize.intWholeCell * 81 + 8;
		var intZoom = (m_objSize.intZoomCell * 9 + 3) * 4;
		var objRoot = null;
		var objReply = null;
		var strRoot;
		var strReply;
		var strPieces = '';
		var intMove;
		var intMark = -1;
		var objPiece;
		var intPiece;

		element('.geSlotsTitle').textContent = m_strTreeTitle;
		element('.geSlotsNote').textContent = m_strTreeNote;
		objContext_a.fillStyle = '#0e1116';
		objContext_a.fillRect(0, 0, m_objSize.intSlotsW, m_objSize.intSlotsH);

		if (m_objPeek !== null && m_objPeek.objRoot !== null)
		{
			objRoot = m_objPeek.objRoot;
			objReply = m_objPeek.objReply;
			strPieces = m_strRootPieces;
			strRoot = m_strPeekSide + ': ' + objRoot.arrCodes.length + ' real' + (m_blnThinking ? ' (searching)' : ' (last search)');
			if (objReply !== null)
			{
				strReply = 'replies to ' + m_arrRootText[m_objPeek.intChild] + ': ' + objReply.arrCodes.length + ' real';
			}
			else
			{
				strReply = 'replies: not held';
			}
		}
		else
		{
			// no search yet: the moves here, not scored
			objRoot = { arrCodes: [], arrValues: [], arrKnown: [], arrDone: [], arrTotal: [], intBest: -1 };
			for (intMove = 0; intMove < m_arrLegal.length; intMove++)
			{
				objRoot.arrCodes.push(m_arrLegal[intMove].intCode);
				objRoot.arrValues.push(0);
				objRoot.arrKnown.push(0);
				objRoot.arrDone.push(0);
				objRoot.arrTotal.push(1);
			}
			strPieces = piecesOf(m_objChess.side());
			strRoot = sideName(m_objChess.side()) + ': ' + objRoot.arrCodes.length + ' real';
			strReply = 'replies: shown when the engine searches';
			if (m_intSelected >= 0)
			{
				for (intPiece = 0; intPiece < 16; intPiece++)
				{
					objPiece = m_objChess.piece(m_objChess.side() * 16 + intPiece);
					if (objPiece.intStatus !== 0 && objPiece.intSquare === m_intSelected)
					{
						intMark = intPiece;
					}
				}
			}
		}
		drawSlotGrid(objContext_a, 4, 22, m_objSize.intWholeCell, 9, objRoot, 'the whole ply: 6561 slots', -1, intMark, '');
		drawSlotGrid(objContext_a, intWhole + 20, 22, m_objSize.intZoomCell, 4, objRoot, strRoot, m_intHoverMove, intMark, strPieces);
		drawSlotGrid(objContext_a, intWhole + 36 + intZoom, 22, m_objSize.intZoomCell, 4, objReply, strReply, -1, -1, '');
	}

	function element(strSelector_a)
	{
		return document.querySelector('#' + m_strRoot + ' ' + strSelector_a);
	}

	// the engine's turn: start a search and carry it on in slices so the screen can follow it
	function engineMove()
	{
		var intPlies = parseInt(element('.gePlies').value, 10);
		var numGuard = parseFloat(element('.geGuard').value);
		var blnCut = element('.geCut').checked;
		var blnShuffle = element('.geShuffle').checked;
		var objPlan = m_objChess.plan(intPlies);

		m_intTimer = 0;
		m_strShown = element((m_objChess.side() === 0) ? '.geWhite' : '.geBlack').value;
		element('.geSlotInfo').textContent = '';
		if (m_strShown === 'cause')
		{
			causeStart();
		}
		else if (m_strShown === 'tree')
		{
			treeStart(intPlies, numGuard, blnCut, blnShuffle, objPlan);
		}
		else
		{
			pluginStart(m_strShown, { intPlies: intPlies, numMegabytes: numGuard, blnCut: blnCut, blnShuffle: blnShuffle, strReader: element('.geReader').value, intPly: m_intPlyCount });
		}
	}

	// size a canvas in screen pixels and return its context scaled for the device
	function fit(objCanvas_a, intWidth_a, intHeight_a)
	{
		var numRatio = window.devicePixelRatio || 1;
		var objContext;

		if (objCanvas_a.width !== Math.round(intWidth_a * numRatio) || objCanvas_a.height !== Math.round(intHeight_a * numRatio))
		{
			objCanvas_a.width = Math.round(intWidth_a * numRatio);
			objCanvas_a.height = Math.round(intHeight_a * numRatio);
			objCanvas_a.style.width = intWidth_a + 'px';
			objCanvas_a.style.height = intHeight_a + 'px';
		}
		objContext = objCanvas_a.getContext('2d');
		objContext.setTransform(numRatio, 0, 0, numRatio, 0, 0);

		return objContext;
	}

	// the pointer over the predictor's planes: the line of play in the cell under it
	function hoverCause(numX_a, numY_a)
	{
		var objState = m_objCauseState;
		var intColumn = Math.floor((numX_a - 4) / m_objCauseLayout.intStepX);
		var intRow = Math.floor((numY_a - 16) / m_objCauseLayout.intStepY);
		var intZ = Math.floor((numX_a - 4 - intColumn * m_objCauseLayout.intStepX) / m_objCauseLayout.intCell);
		var intY = Math.floor((numY_a - 16 - intRow * m_objCauseLayout.intStepY) / m_objCauseLayout.intCell);
		var intX = intRow * 3 + intColumn;
		var strInfo = '';
		var intScore;

		if (intColumn >= 0 && intColumn < 3 && intRow >= 0 && intRow < 3 && intZ >= 0 && intZ < 9 && intY >= 0 && intY < 9)
		{
			strInfo = 'candidate ' + (intX + 1) + ((intX < objState.arrX.length) ? (' ' + objState.arrX[intX].strText) : '');
			strInfo += ' / their reply ' + (intY + 1) + ((intX < objState.arrY.length && intY < objState.arrY[intX].length) ? (' ' + objState.arrY[intX][intY].strText) : '');
			strInfo += ' / my follow-up ' + (intZ + 1) + ((intX < objState.arrZ.length && objState.arrZ[intX][intY] !== undefined && intZ < objState.arrZ[intX][intY].length) ? (' ' + objState.arrZ[intX][intY][intZ].strText) : '');
			if (readCuboid(objState.arrPresent, 9, intX, intY, intZ) === 1)
			{
				intScore = objState.arrRaw[getIndex(9, intX, intY, intZ)];
				strInfo += ': ' + m_arrTritNames[readCuboid(objState.arrCuboid, 9, intX, intY, intZ)] + ' (' + intScore + ' against ' + objState.intBaseline + ' now)';
			}
			else
			{
				strInfo += ': ghost';
			}
		}
		else
		{
			intX = -1;
			intY = -1;
			intZ = -1;
		}
		element('.geSlotInfo').textContent = strInfo;
		if (intX !== m_intHoverX || intY !== m_intHoverY || intZ !== m_intHoverZ)
		{
			m_intHoverX = intX;
			m_intHoverY = intY;
			m_intHoverZ = intZ;
			drawSlots();
		}
	}

	function indexOfCode(intCode_a)
	{
		var intResult = -1;
		var intMove;

		if (m_objPeek !== null && m_objPeek.objRoot !== null)
		{
			for (intMove = 0; intMove < m_objPeek.objRoot.arrCodes.length; intMove++)
			{
				if (m_objPeek.objRoot.arrCodes[intMove] === intCode_a)
				{
					intResult = intMove;
				}
			}
		}

		return intResult;
	}

	// write a move to the log with everything it is: the piece slot, the digits, the status writes, the verdict
	function logMove(objMove_a, arrBefore_a)
	{
		var intSide = m_objChess.side() ^ 1;		// the side that has just moved
		var intCode = objMove_a.intCode;
		var intPiece = Math.floor(intCode / 81);
		var intDir = Math.floor(intCode / 9) % 9;
		var intExtent = intCode % 9;
		var intCell = objMove_a.intCell;
		var strLine;
		var intIndex;
		var objPiece;

		strLine = Math.ceil(m_intPlyCount / 2) + (intSide === 0 ? '. ' : '... ') + objMove_a.strText;
		strLine += '   piece #' + (intSide * 16 + intPiece) + ' ' + m_arrDirNames[intDir] + ' extent ' + intExtent;
		strLine += '   code ' + intCode + ' = ' + digits(intCode);
		addLog(strLine);
		m_arrChanged = [];
		for (intIndex = 0; intIndex < 32; intIndex++)
		{
			objPiece = m_objChess.piece(intIndex);
			if (objPiece.intStatus !== arrBefore_a[intIndex])
			{
				m_arrChanged.push(intIndex);
				addLog('  status write: piece #' + intIndex + ' ' + m_arrStatusNames[arrBefore_a[intIndex]] + ' -> ' + m_arrStatusNames[objPiece.intStatus]);
			}
		}
		addLog('  verdict: ' + m_arrCNames[intCell % 3] + ', ' + m_arrANames[Math.floor(intCell / 9)] + ', ' + m_arrBNames[Math.floor(intCell / 3) % 3] + ' -> ' + m_arrVerdictNames[objMove_a.intVerdict + 1]);
		m_intHoverCell = intCell;
	}

	// a match: the white method and the black method play 12 games from 6 openings, each opening twice with
	// the colours changed over
	function matchGame()
	{
		var blnAWhite = ((m_objMatch.intGame % 2) === 0);

		m_intTimer = 0;
		element('.geWhite').value = blnAWhite ? m_objMatch.strA : m_objMatch.strB;
		element('.geBlack').value = blnAWhite ? m_objMatch.strB : m_objMatch.strA;
		m_intHuman = -1;
		m_objGame.fen(matchOpening(Math.floor(m_objMatch.intGame / 2)), true);
	}

	// the opening for a pair of games: the listed ones first, then as many more as are asked for, each made
	// from the start by 4 moves picked by a seeded generator, so opening 7 is the same every time
	function matchOpening(intOpening_a)
	{
		var strFen = '';
		var objChess;
		var arrMoves;
		var intSeed = intOpening_a * 7919 + 17;
		var intPly;

		if (intOpening_a < m_arrOpenings.length)
		{
			strFen = m_arrOpenings[intOpening_a];
		}
		else
		{
			objChess = new JChess();
			for (intPly = 0; intPly < 4; intPly++)
			{
				arrMoves = objChess.moves();
				intSeed = (intSeed * 1103515245 + 12345) % 2147483648;
				objChess.make(arrMoves[Math.floor(intSeed / 65536) % arrMoves.length]);
			}
			strFen = objChess.fen();
		}

		return strFen;
	}

	// a game of the match has ended: 'white', 'black' or 'draw'
	function matchRecord(strResult_a)
	{
		var blnAWhite = ((m_objMatch.intGame % 2) === 0);
		var intSlot = 2;

		if (strResult_a === 'white')
		{
			intSlot = blnAWhite ? 0 : 1;
		}
		else if (strResult_a === 'black')
		{
			intSlot = blnAWhite ? 1 : 0;
		}
		m_objMatch.arrScore[intSlot]++;
		addLog('match game ' + (m_objMatch.intGame + 1) + ' of ' + m_objMatch.intGames + ': ' + methodTitle(blnAWhite ? m_objMatch.strA : m_objMatch.strB) + ' (white) against ' + methodTitle(blnAWhite ? m_objMatch.strB : m_objMatch.strA) + ' (black): ' + ((strResult_a === 'draw') ? 'drawn' : (strResult_a + ' wins')) + ', ' + m_intPlyCount + ' plies');
		addLog('match so far: ' + methodTitle(m_objMatch.strA) + ' ' + m_objMatch.arrScore[0] + ', ' + methodTitle(m_objMatch.strB) + ' ' + m_objMatch.arrScore[1] + ', drawn ' + m_objMatch.arrScore[2]);
		m_objMatch.intGame++;
		if (m_objMatch.intGame < m_objMatch.intGames)
		{
			m_intTimer = window.setTimeout(matchGame, 800);
		}
		else
		{
			addLog('match over');
			element('.geWhite').value = m_objMatch.strA;
			element('.geBlack').value = m_objMatch.strB;
			m_objMatch = null;
			setStatus();
		}
	}

	// the methods on the list as the options of a select
	function methodOptions()
	{
		var strHtml = '';
		var intIndex;

		for (intIndex = 0; intIndex < g_objJChessMethods.arrMethods.length; intIndex++)
		{
			strHtml += '<option value="' + g_objJChessMethods.arrMethods[intIndex].strName + '">' + g_objJChessMethods.arrMethods[intIndex].strTitle + '</option>';
		}

		return strHtml;
	}

	function methodTitle(strName_a)
	{
		var objMethod = jchessMethodFind(strName_a);

		return (objMethod !== null) ? objMethod.strTitle : strName_a;
	}

	function onAuto()
	{
		cancelSearch();
		m_objMatch = null;
		if (m_intHuman < 0)
		{
			m_intHuman = m_objChess.side();
			addLog('the engine stops playing both sides: you play ' + sideName(m_intHuman));
		}
		else
		{
			m_intHuman = -1;
			addLog('the engine plays both sides');
		}
		afterMove();
	}

	function onBoardClick(objEvent_a)
	{
		var objRect = element('.geBoard').getBoundingClientRect();
		var numCell = m_objSize.intBoard / 8;
		var intFile = Math.floor((objEvent_a.clientX - objRect.left) / numCell);
		var intRow = Math.floor((objEvent_a.clientY - objRect.top) / numCell);
		var blnFlip = (m_intHuman === 1);
		var intSquare;
		var arrCodes = [];
		var blnOwn = false;
		var intMove;

		if (!m_blnThinking && m_objChess.side() === m_intHuman && intFile >= 0 && intFile < 8 && intRow >= 0 && intRow < 8)
		{
			intSquare = (blnFlip ? (7 - intFile) : intFile) + (blnFlip ? intRow : (7 - intRow)) * 8;
			m_arrPromote = null;
			element('.gePromote').style.visibility = 'hidden';
			for (intMove = 0; intMove < m_arrLegal.length; intMove++)
			{
				if (m_arrLegal[intMove].intFrom === m_intSelected && m_arrLegal[intMove].intTo === intSquare)
				{
					arrCodes.push(m_arrLegal[intMove]);
				}
				if (m_arrLegal[intMove].intFrom === intSquare)
				{
					blnOwn = true;
				}
			}
			if (arrCodes.length === 1)
			{
				play(arrCodes[0]);
			}
			else if (arrCodes.length > 1)
			{
				// a pawn reaching the far side: which status it takes is asked
				m_arrPromote = arrCodes;
				element('.gePromote').style.visibility = 'visible';
			}
			else
			{
				m_intSelected = blnOwn ? intSquare : -1;
				m_objPeek = null;
				redraw();
			}
		}
	}

	function onMatch()
	{
		cancelSearch();
		if (m_objMatch !== null)
		{
			m_objMatch = null;
			m_intHuman = m_objChess.side();
			addLog('match stopped: you play ' + sideName(m_intHuman));
			afterMove();
		}
		else
		{
			m_objMatch = { strA: element('.geWhite').value, strB: element('.geBlack').value, intGame: 0, intGames: Math.max(1, Math.min(1000, parseInt(element('.geGames').value, 10) || 12)), arrScore: [0, 0, 0] };
			m_arrLog = [];
			addLog('match: ' + methodTitle(m_objMatch.strA) + ' against ' + methodTitle(m_objMatch.strB) + ', ' + m_objMatch.intGames + ' game' + ((m_objMatch.intGames === 1) ? '' : 's') + ' from ' + Math.ceil(m_objMatch.intGames / 2) + ' opening' + ((m_objMatch.intGames <= 2) ? '' : 's') + ', colours changed over each game');
			matchGame();
		}
	}

	function onNew()
	{
		m_objMatch = null;
		m_objGame.newGame();
	}

	function onPromote(objEvent_a)
	{
		var intExtent = parseInt(objEvent_a.target.getAttribute('data-extent'), 10);
		var objChosen = null;
		var intMove;

		if (m_arrPromote !== null)
		{
			for (intMove = 0; intMove < m_arrPromote.length; intMove++)
			{
				if ((m_arrPromote[intMove].intCode % 9) === intExtent)
				{
					objChosen = m_arrPromote[intMove];
				}
			}
			if (objChosen !== null)
			{
				play(objChosen);
			}
		}
	}

	// the pointer over the slot grid: which root move is under it
	function onSlotsMove(objEvent_a)
	{
		var objRect = element('.geSlots').getBoundingClientRect();
		var intCell = m_objSize.intZoomCell;
		var intStep = intCell * 9 + 3;
		var numX = objEvent_a.clientX - objRect.left - (m_objSize.intWholeCell * 81 + 8 + 20);
		var numY = objEvent_a.clientY - objRect.top - 22;
		var intBlockX = Math.floor(numX / intStep);
		var intBlockY = Math.floor(numY / intStep);
		var intDir = Math.floor((numX - intBlockX * intStep) / intCell);
		var intExtent = Math.floor((numY - intBlockY * intStep) / intCell);

		if (m_strShown === 'cause' && m_objCauseState !== null)
		{
			hoverCause(objEvent_a.clientX - objRect.left, objEvent_a.clientY - objRect.top);
		}
		else if (pluginShown())
		{
			element('.geSlotInfo').textContent = '';
		}
		else
		{
			onSlotsMoveTree(intBlockX, intBlockY, intDir, intExtent);
		}
	}

	function onSlotsMoveTree(intBlockX_a, intBlockY_a, intDir_a, intExtent_a)
	{
		var intCode = -1;
		var intFound = -1;
		var arrCodes = [];
		var intMove;
		var strInfo = '';

		if (intBlockX_a >= 0 && intBlockX_a < 4 && intBlockY_a >= 0 && intBlockY_a < 4 && intDir_a >= 0 && intDir_a < 9 && intExtent_a >= 0 && intExtent_a < 9)
		{
			intCode = ((intBlockY_a * 4 + intBlockX_a) * 9 + intDir_a) * 9 + intExtent_a;
		}
		if (m_objPeek !== null && m_objPeek.objRoot !== null)
		{
			arrCodes = m_objPeek.objRoot.arrCodes;
		}
		else
		{
			for (intMove = 0; intMove < m_arrLegal.length; intMove++)
			{
				arrCodes.push(m_arrLegal[intMove].intCode);
			}
		}
		if (intCode >= 0)
		{
			for (intMove = 0; intMove < arrCodes.length; intMove++)
			{
				if (arrCodes[intMove] === intCode)
				{
					intFound = intMove;
				}
			}
			strInfo = 'slot ' + intCode + ' = ' + digits(intCode) + '   ' + m_arrDirNames[intDir_a] + ' extent ' + intExtent_a;
			if (intFound < 0)
			{
				strInfo += '   ghost';
			}
			else if (m_objPeek !== null && m_objPeek.objRoot !== null)
			{
				strInfo += '   ' + m_arrRootText[intFound];
				if (m_objPeek.objRoot.arrKnown[intFound] !== 0)
				{
					strInfo += '   value ' + m_objPeek.objRoot.arrValues[intFound] + '   subtree ' + m_objPeek.objRoot.arrDone[intFound] + ' of ' + m_objPeek.objRoot.arrTotal[intFound] + ' scored';
				}
				else
				{
					strInfo += '   not scored yet';
				}
			}
			else
			{
				strInfo += '   ' + m_arrLegal[intFound].strText + '   verdict: ' + m_arrVerdictNames[m_arrLegal[intFound].intVerdict + 1];
				m_intHoverCell = m_arrLegal[intFound].intCell;
			}
		}
		element('.geSlotInfo').textContent = strInfo;
		if (intFound !== m_intHoverMove)
		{
			m_intHoverMove = intFound;
			if (m_objSearch !== null && m_objPeek !== null)
			{
				m_objPeek = m_objChess.searchPeek(m_objSearch, m_intHoverMove);
			}
			drawSlots();
			drawNonoid();
		}
	}

	function onSwap()
	{
		cancelSearch();
		m_objMatch = null;
		m_intHuman = (m_intHuman === 0) ? 1 : 0;
		addLog('you play ' + sideName(m_intHuman));
		afterMove();
	}

	function onUndo()
	{
		var intBack = (m_intHuman < 0) ? 1 : ((m_objChess.side() === m_intHuman) ? 2 : 1);

		cancelSearch();
		m_objMatch = null;
		if (m_intTaken >= intBack)
		{
			watchersTell('back', intBack);
			while (intBack > 0)
			{
				m_arrKeys.pop();
				m_objChess.unmake();
				m_intTaken--;
				m_intPlyCount--;
				intBack--;
			}
			m_intLastFrom = -1;
			m_intLastTo = -1;
			m_arrChanged = [];
			m_objPeek = null;
			m_objSearch = null;
			m_objCause.forget(m_intPlyCount);
			m_objCauseState = null;
			m_objPredicted = null;
			m_objNextPredicted = null;
			while (m_arrValues.length > 0 && m_arrValues[m_arrValues.length - 1].intPly >= m_intPlyCount)
			{
				m_arrValues.pop();
			}
			addLog('taken back');
		}
		else
		{
			addLog('nothing to take back');
		}
		afterMove();
	}

	// how the search is paced: the milliseconds worked in a slice, and waited between slices
	function pace()
	{
		var strPace = element('.gePace').value;
		var objResult = { intWork: 14, intWait: 0 };

		if (strPace === 'watch')
		{
			objResult = { intWork: 5, intWait: 24 };
		}
		else if (strPace === 'slow')
		{
			objResult = { intWork: 1, intWait: 70 };
		}

		return objResult;
	}

	// the 16 pieces of a side as letters (upper case white), . for dead
	function piecesOf(intSide_a)
	{
		var strLetters = '.ppnbrrqkk';
		var strResult = '';
		var intPiece;
		var strLetter;

		for (intPiece = 0; intPiece < 16; intPiece++)
		{
			strLetter = strLetters.charAt(m_objChess.piece(intSide_a * 16 + intPiece).intStatus);
			strResult += (intSide_a === 0) ? strLetter.toUpperCase() : strLetter;
		}

		return strResult;
	}

	// make a move of the legal list: by the person or by the engine
	function play(objMove_a)
	{
		var arrBefore = [];
		var intPiece;

		for (intPiece = 0; intPiece < 32; intPiece++)
		{
			arrBefore.push(m_objChess.piece(intPiece).intStatus);
		}
		if (m_objPredicted !== null && m_objPredicted.intPly === m_intPlyCount)
		{
			causeCheck(objMove_a);
		}
		m_objPredicted = m_objNextPredicted;
		m_objNextPredicted = null;
		watchersTell('move', objMove_a.intCode);
		m_objChess.make(objMove_a.intCode);
		m_arrKeys.push(positionKey());
		m_blnAtRoot = false;
		m_intPlyCount++;
		m_intTaken = Math.min(m_intTaken + 1, 32);
		m_intLastFrom = objMove_a.intFrom;
		m_intLastTo = objMove_a.intTo;
		logMove(objMove_a, arrBefore);
		afterMove();
	}

	// is the picture on the screen a plugin's
	function pluginShown()
	{
		return (m_strShown !== 'tree' && m_strShown !== 'cause' && m_objPlugin !== null);
	}

	// a method from the list other than the two built in: start it
	function pluginStart(strName_a, objOptions_a)
	{
		m_objPluginMethod = jchessMethodFind(strName_a);
		if (m_objPlugins[strName_a] === undefined)
		{
			m_objPlugins[strName_a] = m_objPluginMethod.create(m_objChess);
		}
		m_objPlugin = m_objPlugins[strName_a];
		m_objPlugin.start(objOptions_a);
		m_blnThinking = true;
		m_numStarted = new Date().getTime();
		m_strPeekSide = sideName(m_objChess.side());
		addLog('');
		addLog(m_strPeekSide + ' moves by ' + m_objPluginMethod.strTitle + ', ' + objOptions_a.intPlies + ' plies');
		setStatus();
		m_intTimer = window.setTimeout(pluginTick, 0);
	}

	// one slice of the plugin's work, then the screen, then the next slice
	function pluginTick()
	{
		var objPace = pace();
		var blnDone;
		var arrLines;
		var intLine;
		var objResult;
		var objMove = null;
		var intMove;

		m_intTimer = 0;
		blnDone = m_objPlugin.step(objPace.intWork);
		m_numElapsed = new Date().getTime() - m_numStarted;
		if (m_objPlugin.lines !== undefined)
		{
			arrLines = m_objPlugin.lines();
			for (intLine = 0; intLine < arrLines.length; intLine++)
			{
				addLog(arrLines[intLine]);
			}
		}
		if (blnDone)
		{
			m_blnThinking = false;
			objResult = m_objPlugin.result();
			for (intMove = 0; intMove < m_arrLegal.length; intMove++)
			{
				if (m_arrLegal[intMove].intCode === objResult.intMove)
				{
					objMove = m_arrLegal[intMove];
				}
			}
			if (objMove !== null)
			{
				addLog('  best: ' + objMove.strText + ', value ' + objResult.intScore + ' for ' + m_strPeekSide + ', ' + compact(objResult.intNodes) + ' nodes, ' + (m_numElapsed / 1000).toFixed(2) + ' s');
				m_arrValues.push({ intPly: m_intPlyCount, intValue: (m_objChess.side() === 0) ? objResult.intScore : -objResult.intScore, blnWhite: (m_objChess.side() === 0) });
			}
			else
			{
				addLog('  ' + m_objPluginMethod.strTitle + ' gave no legal move');
			}
			redraw();
			if (objMove !== null)
			{
				play(objMove);
			}
		}
		else
		{
			drawSlots();
			showLevels();
			m_intTimer = window.setTimeout(pluginTick, objPace.intWait);
		}
	}

	// the position as it counts for repetition: the board, the side to move, the castling and en passant statuses
	function positionKey()
	{
		return m_objChess.fen().split(' ').slice(0, 4).join(' ');
	}

	function redraw()
	{
		drawBoard();
		drawSlots();
		drawPieces();
		drawNode();
		drawNonoid();
		drawGraph();
		showLevels();
	}

	// how many times the position on the board has come up in this game
	function repeats()
	{
		var intCount = 0;
		var intIndex;

		if (m_arrKeys.length > 0)
		{
			for (intIndex = 0; intIndex < m_arrKeys.length; intIndex++)
			{
				if (m_arrKeys[intIndex] === m_arrKeys[m_arrKeys.length - 1])
				{
					intCount++;
				}
			}
		}

		return intCount;
	}

	// the texts of the replies to one root move (the position must still be the root)
	function replyTexts(intChild_a, objReply_a)
	{
		var arrResult = [];
		var intMove;

		for (intMove = 0; intMove < objReply_a.arrCodes.length; intMove++)
		{
			arrResult.push(m_objChess.lineText([m_objPeek.objRoot.arrCodes[intChild_a], objReply_a.arrCodes[intMove]])[1]);
		}

		return arrResult;
	}

	// red through yellow to green for 0..1, dimmed by the share done
	function scoreColour(numT_a, numShare_a)
	{
		var numR = (numT_a < 0.5) ? 200 : Math.round(200 - (numT_a - 0.5) * 2 * 140);
		var numG = (numT_a < 0.5) ? Math.round(60 + numT_a * 2 * 120) : 180;
		var numB = 60;

		return 'rgb(' + Math.round(numR * numShare_a) + ',' + Math.round(numG * numShare_a) + ',' + Math.round(numB * numShare_a) + ')';
	}

	function setStatus()
	{
		var intWatcher;
		var objSpan;
		var strText;

		if (m_blnThinking)
		{
			strText = m_strPeekSide + ((m_strShown === 'cause') ? ' is predicting...' : ' is searching...') + ' (' + methodTitle(m_strShown) + ')';
		}
		else if (m_arrLegal.length === 0)
		{
			strText = m_objChess.check() ? ('checkmate: ' + sideName(m_objChess.side() ^ 1) + ' wins') : 'stalemate';
		}
		else if (m_blnOver)
		{
			strText = 'drawn';
		}
		else
		{
			strText = sideName(m_objChess.side()) + ' to move' + (m_objChess.check() ? ' (in check)' : '');
			if (m_objChess.side() === m_intHuman)
			{
				strText += ': click a piece, then a square';
			}
		}
		if (m_objMatch !== null)
		{
			strText = 'match game ' + (m_objMatch.intGame + 1) + ' of ' + m_objMatch.intGames + ' - ' + methodTitle(m_objMatch.strA) + ' ' + m_objMatch.arrScore[0] + ', ' + methodTitle(m_objMatch.strB) + ' ' + m_objMatch.arrScore[1] + ', drawn ' + m_objMatch.arrScore[2] + ' - ' + strText;
		}
		element('.geStatus').textContent = strText;
		for (intWatcher = 0; intWatcher < g_objJChessMethods.arrWatchers.length; intWatcher++)
		{
			objSpan = document.querySelector('#' + m_strRoot + ' .geWatcher[data-watcher="' + intWatcher + '"] .geWatchStatus');
			if (objSpan !== null && g_objJChessMethods.arrWatchers[intWatcher].status !== undefined)
			{
				objSpan.textContent = g_objJChessMethods.arrWatchers[intWatcher].status();
			}
		}
		element('.geMatch').textContent = (m_objMatch !== null) ? 'Stop match' : 'Match';
		element('.geAuto').textContent = (m_intHuman < 0) ? 'Stop engine play' : 'Engine plays both';
	}

	// the levels of the search as a table: slots, nodes held, bytes, and the work below the last held level
	function showLevels()
	{
		var strHtml = '';
		var intLevel;
		var intHeld;
		var intCount;
		var numRate;
		var numSlots;
		var numReal;

		if (m_strShown === 'cause' && m_objCauseState !== null)
		{
			strHtml = causeHtml();
		}
		else if (pluginShown())
		{
			strHtml = (m_objPlugin.html !== undefined) ? m_objPlugin.html() : '<div class="gsLevelLine">this method gives no numbers</div>';
			strHtml += '<div class="gsLevelLine">' + (m_numElapsed / 1000).toFixed(2) + ' s</div>';
		}
		else if (m_objSearch === null)
		{
			strHtml = '<div class="gsLevelLine">no search yet</div>';
		}
		else
		{
			intHeld = m_objSearch.intHeld;
			strHtml += '<table class="gsTable"><tr><th class="gsCell">level</th><th class="gsCell">slots (9 to the 4 x level)</th><th class="gsCell">nodes held</th><th class="gsCell">bytes</th><th class="gsCell gsCellBar">slots against real, log scale</th></tr>';
			for (intLevel = 0; intLevel <= m_objSearch.intPlies; intLevel++)
			{
				strHtml += '<tr><td class="gsCell">' + intLevel + '</td><td class="gsCell">' + compact(Math.pow(6561, intLevel)) + '</td>';
				if (intLevel < m_objSearch.arrCounts.length)
				{
					strHtml += '<td class="gsCell">' + compact(m_objSearch.arrCounts[intLevel]) + '</td><td class="gsCell">' + compact(m_objSearch.arrCounts[intLevel] * (2 * intLevel + 13)) + '</td>';
				}
				else if (intLevel === m_objSearch.intStoppedAt)
				{
					strHtml += '<td class="gsCell gsWarn" colspan="2">' + compact(m_objSearch.numRefused) + ' bytes: over the guard</td>';
				}
				else
				{
					strHtml += '<td class="gsCell gsDim" colspan="2">not held</td>';
				}
				numSlots = Math.log(Math.pow(6561, intLevel)) / Math.log(Math.pow(6561, m_objSearch.intPlies));
				numReal = (intLevel < m_objSearch.arrCounts.length) ? (Math.log(Math.max(1, m_objSearch.arrCounts[intLevel])) / Math.log(Math.pow(6561, m_objSearch.intPlies))) : 0;
				strHtml += '<td class="gsCell gsCellBar"><div class="gsBarSlots" style="width:' + Math.round(numSlots * 100) + '%"><div class="gsBarReal" style="width:' + ((numSlots > 0) ? Math.round(100 * numReal / numSlots) : 100) + '%"></div></div></td>';
				strHtml += '</tr>';
			}
			strHtml += '</table>';
			intCount = m_objSearch.arrCounts[intHeld];
			strHtml += '<div class="gsLevelLine">held ' + compact(m_objSearch.numBytes) + ' of ' + compact(m_objSearch.numBudget) + ' bytes</div>';
			if (m_objSearch.intPlies - intHeld > 0)
			{
				strHtml += '<div class="gsLevelLine">each of the ' + compact(intCount) + ' nodes of level ' + intHeld + ' is a subtree of ' + (m_objSearch.intPlies - intHeld) + ' plies, searched from its address</div>';
			}
			else
			{
				strHtml += '<div class="gsLevelLine">every level is held: each of the ' + compact(intCount) + ' nodes of level ' + intHeld + ' is scored as it stands</div>';
			}
			strHtml += '<div class="gsBarOuter"><div class="gsBarInner" style="width:' + ((m_objSearch.intPhase === 0) ? 0 : Math.round(100 * m_objSearch.intNext / Math.max(1, intCount))) + '%"></div></div>';
			strHtml += '<div class="gsLevelLine">scored ' + compact(m_objSearch.intNext) + ' of ' + compact(intCount) + '</div>';
			numRate = (m_numElapsed > 0) ? (m_objSearch.intNodes / (m_numElapsed / 1000)) : 0;
			strHtml += '<div class="gsLevelLine">' + compact(m_objSearch.intNodes) + ' nodes, ' + compact(m_objSearch.intGhosts) + ' ghosts dropped, ' + (m_numElapsed / 1000).toFixed(2) + ' s, ' + compact(numRate) + ' nodes/s</div>';
			if (m_objSearch.intPhase === 3)
			{
				strHtml += '<div class="gsLevelLine gsGood">flowed up: ' + ((m_objSearch.intMove >= 0) ? (m_arrRootText[indexOfCode(m_objSearch.intMove)] + ', value ' + m_objSearch.intScore) : 'no move') + '</div>';
			}
		}
		element('.geLevels').innerHTML = strHtml;
	}

	function sideName(intSide_a)
	{
		return (intSide_a === 0) ? 'white' : 'black';
	}

	function squareOf(strSquare_a)
	{
		return (strSquare_a.charCodeAt(0) - 97) + (strSquare_a.charCodeAt(1) - 49) * 8;
	}

	function squareText(intSquare_a)
	{
		return String.fromCharCode(97 + (intSquare_a & 7)) + String.fromCharCode(49 + (intSquare_a >> 3));
	}

	// one slice of the search, then the screen, then the next slice
	function tick()
	{
		var blnDone;
		var arrAddress;
		var arrLine;
		var intDigit;
		var intTenth;
		var intCount;
		var intChild;
		var objMove = null;
		var intMove;
		var objAll;
		var objPace = pace();

		m_intTimer = 0;
		blnDone = m_objChess.searchStep(m_objSearch, objPace.intWork);
		m_numElapsed = new Date().getTime() - m_numStarted;

		// the levels as they are made
		while (m_intLoggedHeld < m_objSearch.intHeld)
		{
			m_intLoggedHeld++;
			addLog('  level ' + m_intLoggedHeld + ': ' + compact(m_objSearch.arrCounts[m_intLoggedHeld]) + ' nodes of ' + compact(Math.pow(6561, m_intLoggedHeld)) + ' slots, ' + compact(m_objSearch.arrCounts[m_intLoggedHeld] * (2 * m_intLoggedHeld + 13)) + ' bytes (counted, then made)');
			if (m_objSearch.intPhase >= 1 && m_intLoggedHeld === m_objSearch.intHeld)
			{
				if (m_objSearch.intStoppedAt >= 0)
				{
					addLog('  level ' + m_objSearch.intStoppedAt + ' would take ' + compact(m_objSearch.numRefused) + ' bytes: over the guard, not made');
				}
				if (m_objSearch.intPlies - m_objSearch.intHeld > 0)
				{
					addLog('  each of the ' + compact(m_objSearch.arrCounts[m_objSearch.intHeld]) + ' nodes of level ' + m_objSearch.intHeld + ' is now a subtree of ' + (m_objSearch.intPlies - m_objSearch.intHeld) + ' plies');
				}
			}
		}

		m_objPeek = m_objChess.searchPeek(m_objSearch, m_intHoverMove);
		if (m_objPeek.objReply !== null && m_arrReplyText[m_objPeek.intChild] === undefined)
		{
			m_arrReplyText[m_objPeek.intChild] = replyTexts(m_objPeek.intChild, m_objPeek.objReply);
		}

		// the node at work
		arrAddress = m_objChess.searchAddress(m_objSearch);
		if (arrAddress !== null)
		{
			m_strNodeBoard = m_objChess.boardAt(arrAddress);
			arrLine = m_objChess.lineText(arrAddress);
			m_strNodeLine = arrLine.join(' ');
			m_strNodeDigits = '';
			for (intDigit = 0; intDigit < arrAddress.length; intDigit++)
			{
				m_strNodeDigits += ((intDigit > 0) ? '  /  ' : '') + digits(arrAddress[intDigit]);
			}
		}

		// progress in tenths
		intCount = m_objSearch.arrCounts[m_objSearch.intHeld];
		intTenth = (m_objSearch.intPhase >= 1) ? Math.floor(10 * m_objSearch.intNext / Math.max(1, intCount)) : 0;
		if (intTenth > m_intLoggedTenth && !blnDone)
		{
			m_intLoggedTenth = intTenth;
			addLog('  scored ' + compact(m_objSearch.intNext) + ' of ' + compact(intCount) + ((m_objPeek.objRoot !== null && m_objPeek.objRoot.intBest >= 0) ? ('; best so far ' + m_arrRootText[m_objPeek.objRoot.intBest] + ' ' + m_objPeek.objRoot.arrValues[m_objPeek.objRoot.intBest]) : ''));
		}

		if (blnDone)
		{
			m_blnThinking = false;
			// the replies of every root move, kept while the position is still the root
			if (m_objSearch.intHeld >= 2)
			{
				for (intChild = 0; intChild < m_objPeek.objRoot.arrCodes.length; intChild++)
				{
					if (m_arrReplyText[intChild] === undefined)
					{
						objAll = m_objChess.searchPeek(m_objSearch, intChild);
						if (objAll.objReply !== null)
						{
							m_arrReplyText[intChild] = replyTexts(intChild, objAll.objReply);
						}
					}
				}
			}
			addLog('  flow up: ' + compact(m_objSearch.intNodes) + ' nodes, ' + compact(m_objSearch.intGhosts) + ' ghosts dropped, ' + (m_numElapsed / 1000).toFixed(2) + ' s');
			if (m_objSearch.intMove >= 0)
			{
				addLog('  best: ' + m_arrRootText[indexOfCode(m_objSearch.intMove)] + ', value ' + m_objSearch.intScore + ' for ' + m_strPeekSide);
				m_arrValues.push({ intPly: m_intPlyCount, intValue: (m_objChess.side() === 0) ? m_objSearch.intScore : -m_objSearch.intScore, blnWhite: (m_objChess.side() === 0) });
				for (intMove = 0; intMove < m_arrLegal.length; intMove++)
				{
					if (m_arrLegal[intMove].intCode === m_objSearch.intMove)
					{
						objMove = m_arrLegal[intMove];
					}
				}
			}
			redraw();
			if (objMove !== null)
			{
				play(objMove);
			}
		}
		else
		{
			drawSlots();
			drawNode();
			drawNonoid();
			showLevels();
			m_intTimer = window.setTimeout(tick, objPace.intWait);
		}
	}

	// the full tree: start a search
	function treeStart(intPlies_a, numGuard_a, blnCut_a, blnShuffle_a, objPlan_a)
	{
		var intMove;

		m_objSearch = m_objChess.searchStart({ intPlies: intPlies_a, numMegabytes: numGuard_a, blnCut: blnCut_a, blnShuffle: blnShuffle_a });
		m_blnThinking = true;
		m_blnAtRoot = true;
		m_intLoggedHeld = 0;
		m_intLoggedTenth = 0;
		m_intHoverMove = -1;
		m_numStarted = new Date().getTime();
		m_strPeekSide = sideName(m_objChess.side());
		m_strRootPieces = piecesOf(m_objChess.side());
		m_arrRootText = [];
		m_arrReplyText = [];
		for (intMove = 0; intMove < m_arrLegal.length; intMove++)
		{
			m_arrRootText.push(m_arrLegal[intMove].strText);
		}
		addLog('');
		addLog(m_strPeekSide + ' searches ' + intPlies_a + ' plies, guard ' + numGuard_a + ' MB' + (blnCut_a ? ', verdict cut on' : '') + (blnShuffle_a ? ', order shuffled' : ''));
		addLog('  plan: ' + objPlan_a.intMoves + ' moves here; level ' + intPlies_a + ' is ' + compact(Math.pow(6561, intPlies_a)) + ' slots, about ' + compact(objPlan_a.arrLevels[intPlies_a].numEstimate) + ' real');
		setStatus();
		m_intTimer = window.setTimeout(tick, 0);
	}

	// each watcher's controls: how it learns, its file to save and load, back to as supplied, and its line
	function watcherControls()
	{
		var arrWatchers = g_objJChessMethods.arrWatchers;
		var strHtml = '';
		var intWatcher;
		var intMode;
		var objWatcher;

		for (intWatcher = 0; intWatcher < arrWatchers.length; intWatcher++)
		{
			objWatcher = arrWatchers[intWatcher];
			strHtml += '<span class="gsWatcher geWatcher" data-watcher="' + intWatcher + '"><span class="gsLabel">' + objWatcher.strTitle + ':&nbsp;</span>';
			if (objWatcher.arrModes !== undefined && objWatcher.mode !== undefined)
			{
				strHtml += '<label class="gsLabel">learns <select class="gsSelect geWatchMode">';
				for (intMode = 0; intMode < objWatcher.arrModes.length; intMode++)
				{
					strHtml += '<option value="' + objWatcher.arrModes[intMode].strName + '"' + ((objWatcher.arrModes[intMode].strName === objWatcher.mode()) ? ' selected' : '') + '>' + objWatcher.arrModes[intMode].strTitle + '</option>';
				}
				strHtml += '</select></label>';
			}
			strHtml += (objWatcher.save !== undefined) ? '<button class="gsButton geWatchSave">Save</button>' : '';
			strHtml += (objWatcher.load !== undefined) ? '<button class="gsButton geWatchLoad">Load</button><input type="file" class="geWatchFile" style="display:none">' : '';
			strHtml += (objWatcher.reset !== undefined) ? '<button class="gsButton geWatchReset">As supplied</button>' : '';
			strHtml += '&nbsp;<span class="gsLabel geWatchStatus"></span></span>';
		}

		return strHtml;
	}

	// a click or a change inside a watcher's controls
	function watcherEvent(objEvent_a)
	{
		var objTarget = objEvent_a.target;
		var objGroup = objTarget.closest ? objTarget.closest('.geWatcher') : null;
		var objWatcher = (objGroup !== null) ? g_objJChessMethods.arrWatchers[parseInt(objGroup.getAttribute('data-watcher'), 10)] : null;
		var objSaved;
		var objLink;
		var objReader;

		if (objWatcher !== null && objWatcher !== undefined)
		{
			if (objEvent_a.type === 'change' && objTarget.classList.contains('geWatchMode'))
			{
				objWatcher.mode(objTarget.value);
				addLog(objWatcher.strTitle + ' learns: ' + objTarget.options[objTarget.selectedIndex].text);
			}
			else if (objEvent_a.type === 'click' && objTarget.classList.contains('geWatchSave'))
			{
				objSaved = objWatcher.save();
				objLink = document.createElement('a');
				objLink.href = URL.createObjectURL(new Blob([objSaved.strText], { type: 'text/javascript' }));
				objLink.download = objSaved.strName;
				document.body.appendChild(objLink);
				objLink.click();
				document.body.removeChild(objLink);
				addLog(objWatcher.strTitle + ' saved as ' + objSaved.strName);
			}
			else if (objEvent_a.type === 'click' && objTarget.classList.contains('geWatchLoad'))
			{
				objGroup.querySelector('.geWatchFile').click();
			}
			else if (objEvent_a.type === 'change' && objTarget.classList.contains('geWatchFile') && objTarget.files.length > 0)
			{
				objReader = new FileReader();
				objReader.onload = function()
				{
					addLog(objWatcher.strTitle + (objWatcher.load(String(objReader.result)) ? ' loaded from ' : ' NOT loaded, not one of its files: ') + objTarget.files[0].name);
					objTarget.value = '';
					setStatus();
					redraw();
				};
				objReader.readAsText(objTarget.files[0]);
			}
			else if (objEvent_a.type === 'click' && objTarget.classList.contains('geWatchReset'))
			{
				objWatcher.reset();
				if (objGroup.querySelector('.geWatchMode') !== null)
				{
					objGroup.querySelector('.geWatchMode').value = objWatcher.mode();
				}
				addLog(objWatcher.strTitle + ' is as supplied again');
			}
			setStatus();
			redraw();
		}
	}

	// tell every watcher that has the member about something in the game
	function watchersTell(strWhat_a, varValue_a)
	{
		var arrWatchers = g_objJChessMethods.arrWatchers;
		var intWatcher;
		var intSide = m_objChess.side();

		for (intWatcher = 0; intWatcher < arrWatchers.length; intWatcher++)
		{
			if (arrWatchers[intWatcher][strWhat_a] !== undefined)
			{
				if (strWhat_a === 'move')
				{
					arrWatchers[intWatcher].move(m_objChess, varValue_a, { intSide: intSide, strMethod: (intSide === m_intHuman) ? 'person' : element((intSide === 0) ? '.geWhite' : '.geBlack').value });
				}
				else
				{
					arrWatchers[intWatcher][strWhat_a](varValue_a);
				}
			}
		}
	}

	// set a position (a FEN string) and carry on from it; with nothing given, the position as a FEN string.
	// blnMatch_a is the match's own use: the log and the sides are kept.
	this.fen = function(strFen_a, blnMatch_a)
	{
		var varResult = this;

		if (strFen_a === undefined)
		{
			varResult = m_objChess.fen();
		}
		else
		{
			cancelSearch();
			watchersTell('start');
			m_objChess.fen(strFen_a);
			m_objSearch = null;
			m_objPeek = null;
			causeReset();
			m_objPlugin = null;
			m_arrKeys = [positionKey()];
			m_arrChanged = [];
			m_arrValues = [];
			m_intLastFrom = -1;
			m_intLastTo = -1;
			m_intPlyCount = 0;
			m_intTaken = 0;
			m_intHoverCell = -1;
			m_strNodeBoard = '';
			m_numElapsed = 0;
			if (blnMatch_a === true)
			{
				addLog('');
				addLog('match game ' + (m_objMatch.intGame + 1) + ' of ' + m_objMatch.intGames + ': white by ' + methodTitle(element('.geWhite').value) + ', black by ' + methodTitle(element('.geBlack').value));
			}
			else
			{
				if (m_intHuman < 0)
				{
					m_intHuman = 0;
				}
				m_arrLog = [];
				addLog('position set: you play ' + sideName(m_intHuman));
			}
			afterMove();
		}

		return varResult;
	};

	// start again from the start position
	this.newGame = function()
	{
		cancelSearch();
		watchersTell('start');
		m_objChess.reset();
		m_objSearch = null;
		m_objPeek = null;
		causeReset();
		m_objPlugin = null;
		m_arrKeys = [positionKey()];
		m_arrChanged = [];
		m_arrValues = [];
		m_intLastFrom = -1;
		m_intLastTo = -1;
		m_intPlyCount = 0;
		m_intTaken = 0;
		m_intHoverCell = -1;
		m_strNodeBoard = '';
		m_numElapsed = 0;
		if (m_intHuman < 0)
		{
			m_intHuman = 0;
		}
		m_arrLog = [];
		addLog('new game: you play ' + sideName(m_intHuman));
		afterMove();

		return this;
	};

	// fit everything to the root element's size
	this.resize = function()
	{
		var objRoot = document.getElementById(m_strRoot);
		var intPaneW = Math.floor(objRoot.clientWidth / 2) - 18;
		var intPaneH = Math.floor(objRoot.clientHeight / 2) - 18;
		var intBar = element('.gsBar').offsetHeight;
		var intSide;
		var intSlotsH = intPaneH - 110;

		// the board: a quarter of the screen at most, and room beside it for the node and the nonoid
		m_objSize.intBoard = Math.max(160, Math.min(Math.floor(intPaneW * 0.58), intPaneH - intBar - 36));
		intSide = intPaneW - m_objSize.intBoard - 16;
		m_objSize.intNode = Math.max(80, Math.min(intSide, Math.floor((intPaneH - intBar) * 0.36)));
		m_objSize.intNonoidW = Math.max(120, intSide);
		m_objSize.intNonoidH = Math.max(80, intPaneH - intBar - m_objSize.intNode - 92);

		m_objSize.intWholeCell = (intSlotsH >= 300 && intPaneW >= 700) ? 3 : 2;
		m_objSize.intZoomCell = Math.max(3, Math.floor(Math.min((intPaneW - (m_objSize.intWholeCell * 81 + 8) - 44) / 2 / 4 - 3, (intSlotsH - 3) / 4 - 3) / 9));
		m_objSize.intSlotsW = intPaneW;
		m_objSize.intSlotsH = Math.max(m_objSize.intWholeCell * 81 + 8, (m_objSize.intZoomCell * 9 + 3) * 4) + 22 + 4;

		m_objSize.intPiecesW = intPaneW;
		m_objSize.intPiecesH = Math.max(72, Math.min(132, Math.floor(intPaneH * 0.27)));
		m_objSize.intCauseH = Math.max(180, intPaneH - 96);
		m_objSize.intGraphW = intPaneW;
		m_objSize.intGraphH = (intPaneH >= 430) ? Math.min(120, Math.floor(intPaneH * 0.2)) : 0;
		element('.geBoardColumn').style.width = m_objSize.intBoard + 'px';
		redraw();

		return this;
	};

	// constructor body
	build();
	element('.geBoard').addEventListener('click', onBoardClick);
	element('.geSlots').addEventListener('mousemove', onSlotsMove);
	element('.geNew').addEventListener('click', onNew);
	element('.geMatch').addEventListener('click', onMatch);
	document.getElementById(m_strRoot).addEventListener('click', watcherEvent);
	document.getElementById(m_strRoot).addEventListener('change', watcherEvent);
	m_objGame = this;
	element('.geUndo').addEventListener('click', onUndo);
	element('.geSwap').addEventListener('click', onSwap);
	element('.geAuto').addEventListener('click', onAuto);
	element('.gePromote').addEventListener('click', onPromote);
	window.addEventListener('resize', this.resize);
	this.resize();
	this.newGame();
}
