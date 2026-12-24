// jchesslearned.js - method plugins on JNeuralNetwork: a weight for a move learned from games, held as
// infinitesimals, used as a player by itself and to part ties in the nonoid methods.
//
// A move is described by five properties taken from the board with no searching:
//   piece  what moves (pawn, knight, bishop, rook, queen, king)
//   cell   the engine's capture nonoid cell for it, 0 to 26 (quiet / capture / promotion, taken worth less /
//          same / more, target safe / supported / outnumbered)
//   check  1 when it gives check
//   zone   how far up the board it lands, seen from the mover: 0 to 3 (two ranks each)
//   dev    1 when it leaves the mover's first two ranks
// Together they are the move's pattern. The training games (tools/learn) give, for each pattern, how often a
// move of that pattern was there to be played and how often it was the one played. js/plugins/
// jchesslearneddata.js holds those counts. When first needed they are trained into one JNeuralNetwork, a
// record a move, so every count is a weight of infinitesimal nudges.
//
// The weight of a move is how often its pattern was chosen out of how often it was seen, steadied toward
// the average for a pattern seen few times: (chosen + average x 20) / (seen + 20). A pattern never seen is
// given to the network's query, which answers with the nearest pattern it has, and that one's counts are
// used at half strength.
//
// Three methods are registered:
//   learned            plays the move with the greatest weight; nothing is looked ahead
//   collapse-learned   the nonoid collapse with its 9 at each level picked by weight in place of by value
//   wave-learned       the nonoid wave with equal trits at the root parted by weight in place of quick value:
//                      each move's worth is an Infinitesimal, the trit its base and the weight its nudges,
//                      so the weight parts equal trits and can never outweigh one
// It uses only the engine's public members. Needs jchess.js, jneuralnetwork.js, jchessmethods.js,
// jchesscollapse.js, jchesswave.js and (for other than the average weight) jchesslearneddata.js loaded first.
// © 2026 Cyborg Unicorn Pty Ltd

// arrRows: the counts the network is trained from (the supplied file's, or those kept by the browser or
// loaded from a file); intAdded and intGames: the moves and games learned here since those were supplied
var g_objJChessLearned = { objNet: null, objCounts: {}, objNear: {}, arrRows: null, intChosen: 0, intSeen: 0, intPatterns: 0, numTrainMs: 0, intAdded: 0, intGames: 0, strMode: 'winner' };

// the counts as they now stand, as rows [pattern, chosen, seen], most seen first
function jchessLearnedExport()
{
	var objLearned = g_objJChessLearned;
	var arrRows = [];
	var strKey;

	jchessLearnedNet();
	for (strKey in objLearned.objCounts)
	{
		if (objLearned.objCounts.hasOwnProperty(strKey))
		{
			arrRows.push([strKey, objLearned.objCounts[strKey].intChosen, objLearned.objCounts[strKey].intSeen]);
		}
	}
	arrRows.sort(function(arrA_a, arrB_a)
	{
		return (arrB_a[2] - arrA_a[2]) || ((arrA_a[0] < arrB_a[0]) ? -1 : 1);
	});

	return arrRows;
}

// rows read back out of a file made by jchessLearnedText(); null when the text is not one
function jchessLearnedImport(strText_a)
{
	var arrRows = null;
	var intFrom = strText_a.indexOf('g_arrJChessLearned');
	var intOpen = (intFrom >= 0) ? strText_a.indexOf('[', intFrom) : -1;
	var intClose = strText_a.lastIndexOf(']');
	var blnGood = false;
	var intRow;

	if (intOpen >= 0 && intClose > intOpen)
	{
		try
		{
			arrRows = JSON.parse(strText_a.substring(intOpen, intClose + 1).replace(/'/g, '"'));
			blnGood = Array.isArray(arrRows);
			for (intRow = 0; blnGood && intRow < arrRows.length; intRow++)
			{
				blnGood = Array.isArray(arrRows[intRow]) && arrRows[intRow].length === 3 && typeof arrRows[intRow][0] === 'string' && arrRows[intRow][0].split('|').length === 5 && arrRows[intRow][1] >= 0 && arrRows[intRow][2] >= arrRows[intRow][1];
			}
		}
		catch (objError)
		{
			blnGood = false;
		}
	}

	return blnGood ? arrRows : null;
}

// learn from positions seen: each is { arrKeys: the pattern of every legal move, strChosen: the pattern of
// the move played }. Every record goes into the network by its own train(), so the weights are nudged as
// they would have been had these moves been in the training games; the counts are then read back.
function jchessLearnedLearn(arrSightings_a)
{
	var objLearned = g_objJChessLearned;
	var objNet = jchessLearnedNet();
	var objWeights = objNet.getData().propertyWeights;
	var objTouched = {};
	var arrBatch;
	var arrParts;
	var intSighting;
	var intKey;
	var strKey;
	var blnChosen;

	for (intSighting = 0; intSighting < arrSightings_a.length; intSighting++)
	{
		arrBatch = [];
		blnChosen = false;
		for (intKey = 0; intKey < arrSightings_a[intSighting].arrKeys.length; intKey++)
		{
			strKey = arrSightings_a[intSighting].arrKeys[intKey];
			arrParts = strKey.split('|');
			// one move of the chosen pattern was the one played; any others of that pattern were passed over
			arrBatch.push({ piece: arrParts[0], cell: arrParts[1], check: arrParts[2], zone: arrParts[3], dev: arrParts[4], pattern: strKey, outcome: strKey + ((!blnChosen && strKey === arrSightings_a[intSighting].strChosen) ? '|y' : '|n') });
			if (strKey === arrSightings_a[intSighting].strChosen)
			{
				blnChosen = true;
			}
			objTouched[strKey] = true;
		}
		objNet.train(arrBatch);
		objLearned.intAdded++;
	}
	objWeights = objNet.getData().propertyWeights;
	for (strKey in objTouched)
	{
		if (objTouched.hasOwnProperty(strKey))
		{
			if (objLearned.objCounts[strKey] === undefined)
			{
				objLearned.objCounts[strKey] = { intChosen: 0, intSeen: 0 };
				objLearned.intPatterns++;
				objLearned.objNear = {};
			}
			objLearned.intChosen -= objLearned.objCounts[strKey].intChosen;
			objLearned.intSeen -= objLearned.objCounts[strKey].intSeen;
			objLearned.objCounts[strKey].intChosen = (objWeights.outcome[strKey + '|y'] === undefined) ? 0 : objWeights.outcome[strKey + '|y'].getMagnitude().length;
			objLearned.objCounts[strKey].intSeen = objWeights.pattern[strKey].getMagnitude().length;
			objLearned.intChosen += objLearned.objCounts[strKey].intChosen;
			objLearned.intSeen += objLearned.objCounts[strKey].intSeen;
		}
	}
}

// forget the network and train it again from the rows given; with none, from the supplied file's
function jchessLearnedReset(arrRows_a)
{
	var objLearned = g_objJChessLearned;

	objLearned.objNet = null;
	objLearned.objCounts = {};
	objLearned.objNear = {};
	objLearned.arrRows = arrRows_a || null;
	objLearned.intChosen = 0;
	objLearned.intSeen = 0;
	objLearned.intPatterns = 0;
	objLearned.intAdded = 0;
	objLearned.intGames = 0;
	jchessLearnedNet();
}

// rows as the text of js/plugins/jchesslearneddata.js
function jchessLearnedText(arrRows_a)
{
	var strOut = '// jchesslearneddata.js - the counts the learned plugin weighs moves by: [pattern, chosen, seen] for each\n// pattern met. Made by tools/learn or saved from the page; not written by hand.\n// A pattern is piece|capture nonoid cell|check|zone|leaves the first two ranks.\n// \u00a9 2026 Cyborg Unicorn Pty Ltd\n\nvar g_arrJChessLearned = [\n';
	var intRow;

	for (intRow = 0; intRow < arrRows_a.length; intRow++)
	{
		strOut += '\t[\'' + arrRows_a[intRow][0] + '\', ' + arrRows_a[intRow][1] + ', ' + arrRows_a[intRow][2] + ']' + ((intRow < arrRows_a.length - 1) ? ',' : '') + '\n';
	}
	strOut += '];\n';

	return strOut;
}

// the network, trained from the counts the first time it is asked for
function jchessLearnedNet()
{
	var objLearned = g_objJChessLearned;
	var arrData = (objLearned.arrRows !== null) ? objLearned.arrRows : ((typeof g_arrJChessLearned === 'undefined') ? [] : g_arrJChessLearned);
	var numStart = new Date().getTime();
	var objWeights;
	var arrBatch;
	var arrParts;
	var objYes;
	var objNo;
	var intRow;
	var intCopy;
	var strKey;

	if (objLearned.objNet === null)
	{
		objLearned.objNet = new JNeuralNetwork();
		for (intRow = 0; intRow < arrData.length; intRow++)
		{
			strKey = arrData[intRow][0];
			arrParts = strKey.split('|');
			objYes = { piece: arrParts[0], cell: arrParts[1], check: arrParts[2], zone: arrParts[3], dev: arrParts[4], pattern: strKey, outcome: strKey + '|y' };
			objNo = { piece: arrParts[0], cell: arrParts[1], check: arrParts[2], zone: arrParts[3], dev: arrParts[4], pattern: strKey, outcome: strKey + '|n' };
			arrBatch = [];
			for (intCopy = 0; intCopy < arrData[intRow][1]; intCopy++)
			{
				arrBatch.push(objYes);
			}
			for (intCopy = arrData[intRow][1]; intCopy < arrData[intRow][2]; intCopy++)
			{
				arrBatch.push(objNo);
			}
			objLearned.objNet.train(arrBatch);
		}
		// the counts read back out of the network's weights: a weight's nudges are how often its value was seen
		objWeights = objLearned.objNet.getData().propertyWeights;
		for (intRow = 0; intRow < arrData.length; intRow++)
		{
			strKey = arrData[intRow][0];
			objLearned.objCounts[strKey] = {
				intChosen: (objWeights.outcome[strKey + '|y'] === undefined) ? 0 : objWeights.outcome[strKey + '|y'].getMagnitude().length,
				intSeen: objWeights.pattern[strKey].getMagnitude().length
			};
			objLearned.intChosen += objLearned.objCounts[strKey].intChosen;
			objLearned.intSeen += objLearned.objCounts[strKey].intSeen;
			objLearned.intPatterns++;
		}
		objLearned.numTrainMs = new Date().getTime() - numStart;
	}

	return objLearned.objNet;
}

// what describes a move and weighs it, for one engine
function JChessWeigher(objChess_a)
{
	var m_objChess = objChess_a;
	var m_arrKinds = ['dead', 'pawn', 'pawn', 'knight', 'bishop', 'rook', 'rook', 'queen', 'king', 'king'];

	// the counts for a pattern: its own, or the nearest pattern's that the network has
	this.counts = function(strKey_a)
	{
		var objLearned = g_objJChessLearned;
		var objNet = jchessLearnedNet();
		var objResult = { intChosen: 0, intSeen: 0, strFrom: '', blnOwn: false };
		var arrParts;
		var objAnswer;

		if (objLearned.objCounts[strKey_a] !== undefined)
		{
			objResult = { intChosen: objLearned.objCounts[strKey_a].intChosen, intSeen: objLearned.objCounts[strKey_a].intSeen, strFrom: strKey_a, blnOwn: true };
		}
		else if (objLearned.intPatterns > 0)
		{
			if (objLearned.objNear[strKey_a] === undefined)
			{
				arrParts = strKey_a.split('|');
				objAnswer = objNet.query({ piece: arrParts[0], cell: arrParts[1], check: arrParts[2], zone: arrParts[3], dev: arrParts[4] });
				objLearned.objNear[strKey_a] = (objAnswer !== null && objAnswer.result) ? objAnswer.result.pattern : '';
			}
			if (objLearned.objNear[strKey_a] !== '')
			{
				objResult = { intChosen: objLearned.objCounts[objLearned.objNear[strKey_a]].intChosen, intSeen: objLearned.objCounts[objLearned.objNear[strKey_a]].intSeen, strFrom: objLearned.objNear[strKey_a], blnOwn: false };
			}
		}

		return objResult;
	};

	// a move's worth as an Infinitesimal: the base given (a trit), nudged once for each ten-thousandth of
	// its weight, so the weight parts equal bases and never outweighs one
	this.infinitesimal = function(intBase_a, intCode_a)
	{
		var intNudges = Math.round(this.weight(intCode_a) * 10000);
		var strNudges = '1';
		var intNudge;

		for (intNudge = 0; intNudge < intNudges; intNudge++)
		{
			strNudges += '1';
		}

		return new Infinitesimal({ base: intBase_a, offset: 1, magnitude: strNudges });
	};

	// the pattern of a move of the side to move, made before the move is: piece|cell|check|zone|dev
	this.key = function(intCode_a)
	{
		var intSide = m_objChess.side();
		var objPiece = m_objChess.piece(((intSide === 1) ? 16 : 0) + Math.floor(intCode_a / 81));
		var strText = m_objChess.moveText(intCode_a);
		var intFrom = parseInt(strText.charAt(1), 10);
		var intTo = parseInt(strText.charAt(3), 10);
		var intCell = m_objChess.judge(intCode_a).intCell;
		var intCheck;

		if (intSide === 1)
		{
			intFrom = 9 - intFrom;
			intTo = 9 - intTo;
		}
		m_objChess.push(intCode_a);
		intCheck = m_objChess.check() ? 1 : 0;
		m_objChess.pop();

		return m_arrKinds[objPiece.intStatus] + '|' + intCell + '|' + intCheck + '|' + Math.floor((intTo - 1) / 2) + '|' + ((intFrom <= 2 && intTo > 2) ? 1 : 0);
	};

	// the weight of a move of the side to move, 0 to 1
	this.weight = function(intCode_a)
	{
		return this.weightOf(this.counts(this.key(intCode_a)));
	};

	this.weightOf = function(objCounts_a)
	{
		var objLearned = g_objJChessLearned;
		var numAverage = (objLearned.intSeen > 0) ? (objLearned.intChosen / objLearned.intSeen) : 0.03;
		var numSteady = objCounts_a.blnOwn ? 20 : 40;
		var numShare = objCounts_a.blnOwn ? 1 : 0.5;

		return (objCounts_a.intChosen * numShare + numAverage * numSteady) / (objCounts_a.intSeen * numShare + numSteady);
	};
}

// the method that plays by weight alone
function JChessLearned(objChess_a)
{
	var m_objChess = objChess_a;
	var m_objWeigher = new JChessWeigher(objChess_a);
	var m_objState = null;

	// a bar for each move, the longest the heaviest
	this.draw = function(objContext_a, intWidth_a, intHeight_a)
	{
		var objState = m_objState;
		var intTop = 22;
		var intRow = Math.max(8, Math.min(18, Math.floor((intHeight_a - intTop - 4) / Math.max(1, objState.arrMoves.length))));
		var numMost = (objState.arrMoves.length > 0) ? objState.arrMoves[0].numWeight : 1;
		var intMove;

		objContext_a.fillStyle = '#0e1116';
		objContext_a.fillRect(0, 0, intWidth_a, intHeight_a);
		objContext_a.textBaseline = 'middle';
		objContext_a.textAlign = 'left';
		objContext_a.font = '12px sans-serif';
		objContext_a.fillStyle = '#c9d2de';
		objContext_a.fillText('each move weighed by its pattern: chosen out of seen in the training games', 4, 10);
		objContext_a.font = Math.min(12, intRow - 1) + 'px monospace';
		for (intMove = 0; intMove < objState.arrMoves.length; intMove++)
		{
			objContext_a.fillStyle = (intMove === 0) ? '#ffffff' : '#8f9cae';
			objContext_a.fillText(objState.arrMoves[intMove].strText, 4, intTop + intMove * intRow + intRow / 2);
			objContext_a.fillStyle = objState.arrMoves[intMove].blnOwn ? '#4a7fc0' : '#7a6a3a';
			objContext_a.fillRect(60, intTop + intMove * intRow + 1, Math.max(1, Math.round((intWidth_a - 330) * objState.arrMoves[intMove].numWeight / numMost)), intRow - 2);
			objContext_a.fillStyle = '#8f9cae';
			objContext_a.fillText(objState.arrMoves[intMove].strKey + '  ' + objState.arrMoves[intMove].intChosen + ' of ' + objState.arrMoves[intMove].intSeen, intWidth_a - 260, intTop + intMove * intRow + intRow / 2);
		}
	};

	this.html = function()
	{
		var objState = m_objState;
		var objLearned = g_objJChessLearned;
		var strHtml = '<table class="gsTable"><tr><th class="gsCell">move</th><th class="gsCell">pattern</th><th class="gsCell">chosen</th><th class="gsCell">seen</th><th class="gsCell">weight</th></tr>';
		var intMove;

		for (intMove = 0; intMove < objState.arrMoves.length && intMove < 8; intMove++)
		{
			strHtml += '<tr><td class="gsCell">' + objState.arrMoves[intMove].strText + ((intMove === 0) ? ' *' : '') + '</td><td class="gsCell">' + objState.arrMoves[intMove].strKey + (objState.arrMoves[intMove].blnOwn ? '' : ' ~ ' + objState.arrMoves[intMove].strFrom) + '</td><td class="gsCell">' + objState.arrMoves[intMove].intChosen + '</td><td class="gsCell">' + objState.arrMoves[intMove].intSeen + '</td><td class="gsCell">' + objState.arrMoves[intMove].numWeight.toFixed(4) + '</td></tr>';
		}
		strHtml += '</table>';
		strHtml += '<div class="gsLevelLine">pattern: piece | capture nonoid cell | check | zone | leaves the first two ranks. ~ : never seen, the nearest pattern the network has.</div>';
		strHtml += '<div class="gsLevelLine">learned from ' + objLearned.intSeen + ' moves seen, ' + objLearned.intChosen + ' chosen, ' + objLearned.intPatterns + ' patterns; trained into the network in ' + objLearned.numTrainMs + ' ms</div>';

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
		return { intMove: m_objState.intMove, intScore: m_objChess.value(), intNodes: m_objState.arrMoves.length, intReach: 0 };
	};

	this.start = function(objOptions_a)
	{
		m_objState = { arrMoves: [], arrLines: [], intMove: -1, blnDone: false };

		return this;
	};

	this.state = function()
	{
		return m_objState;
	};

	this.step = function(numMilliseconds_a)
	{
		var objState = m_objState;
		var arrMoves;
		var intMove;
		var strKey;
		var objCounts;

		if (!objState.blnDone)
		{
			arrMoves = m_objChess.moves();
			for (intMove = 0; intMove < arrMoves.length; intMove++)
			{
				strKey = m_objWeigher.key(arrMoves[intMove]);
				objCounts = m_objWeigher.counts(strKey);
				objState.arrMoves.push({ intCode: arrMoves[intMove], strText: m_objChess.moveText(arrMoves[intMove]), strKey: strKey, strFrom: objCounts.strFrom, blnOwn: objCounts.blnOwn, intChosen: objCounts.intChosen, intSeen: objCounts.intSeen, numWeight: m_objWeigher.weightOf(objCounts) });
			}
			objState.arrMoves.sort(function(objA_a, objB_a)
			{
				return (objB_a.numWeight - objA_a.numWeight) || (objA_a.intCode - objB_a.intCode);
			});
			if (objState.arrMoves.length > 0)
			{
				objState.intMove = objState.arrMoves[0].intCode;
				objState.arrLines.push('  ' + objState.arrMoves[0].strText + ': pattern ' + objState.arrMoves[0].strKey + ', chosen ' + objState.arrMoves[0].intChosen + ' of ' + objState.arrMoves[0].intSeen + ', weight ' + objState.arrMoves[0].numWeight.toFixed(4));
			}
			objState.blnDone = true;
		}

		return true;
	};
}

jchessMethodRegister({
	strName: 'learned',
	strTitle: 'learned (JNeuralNetwork)',
	strNote: 'Each move weighed by its pattern, learned from games and held as infinitesimal weights in a JNeuralNetwork; the heaviest is played, nothing is looked ahead.',
	create: function(objChess_a) { return new JChessLearned(objChess_a); }
});

jchessMethodRegister({
	strName: 'collapse-learned',
	strTitle: 'nonoid collapse, picked by learned weight',
	strNote: 'The nonoid collapse with the 9 at each level picked by the learned weight of each move in place of by its value.',
	create: function(objChess_a) { return new JChessCollapse(objChess_a, new JChessWeigher(objChess_a)); }
});

jchessMethodRegister({
	strName: 'wave-learned',
	strTitle: 'nonoid wave, ties by learned weight',
	strNote: 'The nonoid wave with equal trits at the root parted by the learned weight, as the infinitesimal part of each move\'s worth.',
	create: function(objChess_a) { return new JChessWave(objChess_a, new JChessWeigher(objChess_a)); }
});

// the watcher: it sees every game on the page, whoever plays, its own included, and learns from them
function JChessLearnedWatcher()
{
	var m_arrSeen = [];			// this game's positions: { intSide, arrKeys, strChosen }
	var m_objWeigher = null;
	var m_objChess = null;
	var m_strStore = 'jchesslearned';

	// what was learned is kept by the browser, so it is there next time the page is opened
	function keep()
	{
		try
		{
			window.localStorage.setItem(m_strStore, JSON.stringify({ arrRows: jchessLearnedExport(), strMode: g_objJChessLearned.strMode, intAdded: g_objJChessLearned.intAdded, intGames: g_objJChessLearned.intGames }));
		}
		catch (objError)
		{
			// no storage here (or it is full): what was learned lasts until the page is closed
		}
	}

	function restore()
	{
		var objKept = null;

		try
		{
			objKept = JSON.parse(window.localStorage.getItem(m_strStore));
		}
		catch (objError)
		{
			objKept = null;
		}
		if (objKept !== null && Array.isArray(objKept.arrRows))
		{
			g_objJChessLearned.arrRows = objKept.arrRows;
			g_objJChessLearned.strMode = objKept.strMode || 'winner';
			g_objJChessLearned.intAdded = objKept.intAdded || 0;
			g_objJChessLearned.intGames = objKept.intGames || 0;
		}
	}

	this.strName = 'learned';
	this.strTitle = 'learned weight';
	this.arrModes = [{ strName: 'off', strTitle: 'off' }, { strName: 'winner', strTitle: 'from the winner (both in a draw)' }, { strName: 'every', strTitle: 'from every move as made' }];

	// in the "every" way a move taken back stays learned; in the "winner" way it is dropped from the game
	this.back = function(intMoves_a)
	{
		m_arrSeen.length = Math.max(0, m_arrSeen.length - intMoves_a);
	};

	this.end = function(strResult_a)
	{
		var arrLearn = [];
		var intSeen;

		if (g_objJChessLearned.strMode === 'winner' && m_arrSeen.length > 0)
		{
			for (intSeen = 0; intSeen < m_arrSeen.length; intSeen++)
			{
				if (strResult_a === 'draw' || (strResult_a === 'white' && m_arrSeen[intSeen].intSide === 0) || (strResult_a === 'black' && m_arrSeen[intSeen].intSide === 1))
				{
					arrLearn.push(m_arrSeen[intSeen]);
				}
			}
			jchessLearnedLearn(arrLearn);
		}
		if (g_objJChessLearned.strMode !== 'off' && m_arrSeen.length > 0)
		{
			g_objJChessLearned.intGames++;
			keep();
		}
		m_arrSeen = [];
	};

	this.load = function(strText_a)
	{
		var arrRows = jchessLearnedImport(strText_a);

		if (arrRows !== null)
		{
			jchessLearnedReset(arrRows);
			keep();
		}

		return (arrRows !== null);
	};

	this.mode = function(strName_a)
	{
		if (strName_a !== undefined)
		{
			g_objJChessLearned.strMode = strName_a;
			keep();
		}

		return g_objJChessLearned.strMode;
	};

	this.move = function(objChess_a, intCode_a, objInfo_a)
	{
		var arrMoves;
		var arrKeys = [];
		var intMove;
		var objSeen;

		if (g_objJChessLearned.strMode !== 'off')
		{
			if (m_objChess !== objChess_a)
			{
				m_objChess = objChess_a;
				m_objWeigher = new JChessWeigher(objChess_a);
			}
			arrMoves = objChess_a.moves();
			for (intMove = 0; intMove < arrMoves.length; intMove++)
			{
				arrKeys.push(m_objWeigher.key(arrMoves[intMove]));
			}
			objSeen = { intSide: objInfo_a.intSide, arrKeys: arrKeys, strChosen: m_objWeigher.key(intCode_a) };
			m_arrSeen.push(objSeen);
			if (g_objJChessLearned.strMode === 'every')
			{
				jchessLearnedLearn([objSeen]);
				keep();
			}
		}
	};

	this.reset = function()
	{
		try
		{
			window.localStorage.removeItem(m_strStore);
		}
		catch (objError)
		{
			// nothing was kept
		}
		g_objJChessLearned.strMode = 'winner';
		jchessLearnedReset(null);
		m_arrSeen = [];
	};

	this.save = function()
	{
		return { strName: 'jchesslearneddata.js', strText: jchessLearnedText(jchessLearnedExport()) };
	};

	this.start = function()
	{
		m_arrSeen = [];
	};

	this.status = function()
	{
		var objLearned = g_objJChessLearned;

		jchessLearnedNet();

		return objLearned.intPatterns + ' patterns from ' + objLearned.intSeen + ' moves; ' + objLearned.intAdded + ' positions learned here from ' + objLearned.intGames + ' game' + ((objLearned.intGames === 1) ? '' : 's');
	};

	if (typeof window !== 'undefined')
	{
		restore();
	}
}

jchessWatcherRegister(new JChessLearnedWatcher());
