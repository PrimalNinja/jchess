// jchessfaces.js - method plugins: the nonoid faces, a family of variants of one idea, registered as
// separate methods so they can be played against each other and against the rest.
// As in the collapse there are three levels (my moves, their replies to each, my answers to each of those)
// and every cell is a trit: 0 loses, 1 even, 2 wins against where I stand now. Here every cell is measured,
// so each of my moves has a whole face (their replies down, my answers across) to be read.
// The variants differ in two things:
//   what goes on an axis (strPick):
//     moves    the 9 best moves                                    (what the collapse does)
//     pieces9  the best move of each piece, the best 9 pieces      (9 pieces, not 9 moves of maybe 3 pieces)
//     pieces16 the best move of each piece, every piece that can move (up to 16)
//   how a face is read (strRead):
//     trit     the worst reply's best answer; equal faces go to the first    (what the collapse does)
//     weight   the same, and equal faces are parted by the face's weighted value: every index on an axis
//              has a weight, first index heaviest, falling by one a step; the value is the weighted mean trit
//     place    the same with place values for weights: each index is worth 3 times the next
//     face     the weighted value alone decides (weights as in weight); no worst reply is looked for
// Every entry on an axis carries the id of its piece (the engine's slot, fixed for the game), so a cause is
// a piece as well as a move, and how often each piece is the cause is counted over the game.
// Each choice is kept as a prediction and checked two plies later, as in the collapse.
// It uses only the engine's public members. Needs jchess.js and jchessmethods.js loaded first.
// © 2026 Cyborg Unicorn Pty Ltd

function JChessFaces(objChess_a, strPick_a, strRead_a)
{
	var m_objChess = objChess_a;
	var m_strPick = strPick_a;
	var m_strRead = strRead_a;
	var m_intWide = (strPick_a === 'pieces16') ? 16 : 9;
	var m_intAbsent = 4;
	var m_intUnknown = 3;
	var m_intQuietDepth = 8;
	var m_intInfinity = 1000000;
	var m_arrBuffers = [];
	var m_arrGains = [];
	var m_arrWeights = [];
	var m_arrPredictions = [null, null];
	var m_arrCauses = [];			// for each of the 32 slots, how often it was the piece holding my choice down
	var m_objTally = { intChecked: 0, intCovered: 0, intExpected: 0, intHeld: 0, intBetter: 0, intWorse: 0 };
	var m_arrNames = ['loses', 'even', 'wins'];
	var m_arrKinds = ['dead', 'pawn', 'pawn', 'knight', 'bishop', 'rook', 'rook', 'queen', 'king', 'king'];
	var m_objState = null;
	var m_intNodes = 0;
	var m_intSlot;

	function buffer(intPly_a)
	{
		while (m_arrBuffers.length <= intPly_a)
		{
			m_arrBuffers.push(new Int16Array(256));
			m_arrGains.push(new Int32Array(256));
		}

		return m_arrBuffers[intPly_a];
	}

	// what goes on an axis for the side to move, best first, as { intCode, intSlot, strText, intOrder }.
	// Each legal move is made and the position valued for the side that made it; a move that mates goes first.
	function candidates(intPly_a, blnQuiet_a)
	{
		var arrMoves = buffer(intPly_a);
		var intCount = m_objChess.pseudo(arrMoves);
		var arrAll = [];
		var arrResult = [];
		var objSeen = {};
		var intMove;
		var intCode;
		var intOrder;
		var intFirst = (m_objChess.side() === 1) ? 16 : 0;		// a move code counts pieces within its own side

		for (intMove = 0; intMove < intCount; intMove++)
		{
			intCode = arrMoves[intMove];
			m_objChess.push(intCode);
			if (m_objChess.safe())
			{
				m_intNodes++;
				if (m_objChess.check() && !replies(intPly_a + 1))
				{
					intOrder = m_intInfinity;
				}
				else
				{
					intOrder = blnQuiet_a ? -quiet(-m_intInfinity, m_intInfinity, intPly_a + 1, m_intQuietDepth) : -m_objChess.value();
				}
				arrAll.push({ intCode: intCode, intSlot: intFirst + Math.floor(intCode / 81), strText: '', intOrder: intOrder });
			}
			m_objChess.pop();
		}
		arrAll.sort(function(objA_a, objB_a)
		{
			return (objB_a.intOrder - objA_a.intOrder) || (objA_a.intCode - objB_a.intCode);
		});
		for (intMove = 0; intMove < arrAll.length && arrResult.length < m_intWide; intMove++)
		{
			if (m_strPick === 'moves' || objSeen[arrAll[intMove].intSlot] === undefined)
			{
				objSeen[arrAll[intMove].intSlot] = true;
				arrAll[intMove].strText = m_objChess.moveText(arrAll[intMove].intCode);
				arrResult.push(arrAll[intMove]);
			}
		}

		return arrResult;
	}

	// a prediction of this side's from two plies back: what did the other side really do, and where do I stand
	function checkPrediction(objPrediction_a, intBase_a)
	{
		var strKey = key();
		var intReply = -1;
		var intIndex;
		var intNow = trit(intBase_a, objPrediction_a.intBase, objPrediction_a.intMargin);
		var strLine;

		for (intIndex = 0; intIndex < objPrediction_a.arrKeys.length; intIndex++)
		{
			if (objPrediction_a.arrKeys[intIndex] === strKey)
			{
				intReply = intIndex;
			}
		}
		m_objTally.intChecked++;
		strLine = '  check of ' + objPrediction_a.strMove + ' (said: ' + m_arrNames[objPrediction_a.intValue] + ' at worst';
		strLine += (objPrediction_a.intWitness >= 0) ? (', held there by ' + objPrediction_a.arrReplies[objPrediction_a.intWitness] + ')') : ')';
		if (intReply < 0)
		{
			strLine += ': the reply played was not one of the ' + objPrediction_a.arrKeys.length + ' looked at';
		}
		else
		{
			m_objTally.intCovered++;
			strLine += ': the reply ' + objPrediction_a.arrReplies[intReply] + ' was one of the ' + objPrediction_a.arrKeys.length;
			if (intReply === objPrediction_a.intWitness)
			{
				m_objTally.intExpected++;
				strLine += ', and the one named';
			}
		}
		strLine += '; it now stands ' + m_arrNames[intNow] + ': ';
		if (intNow === objPrediction_a.intValue)
		{
			m_objTally.intHeld++;
			strLine += 'held';
		}
		else if (intNow > objPrediction_a.intValue)
		{
			m_objTally.intBetter++;
			strLine += 'better than said';
		}
		else
		{
			m_objTally.intWorse++;
			strLine += 'WORSE than said';
		}

		return strLine;
	}

	// every face is filled: read each, choose, keep the choice as a prediction
	function finish()
	{
		var objState = m_objState;
		var intX;
		var intY;
		var objPlane;
		var objBest = null;
		var arrKeys = [];
		var arrReplies = [];
		var objReply;
		var strLine;
		var blnBetter;

		for (intX = 0; intX < objState.arrX.length; intX++)
		{
			objPlane = objState.arrPlanes[intX];
			readFace(intX);
			if (objBest === null)
			{
				blnBetter = true;
			}
			else if (m_strRead === 'face')
			{
				blnBetter = (objPlane.numFace > objBest.numFace);
			}
			else if (m_strRead === 'trit')
			{
				blnBetter = (objPlane.intValue > objBest.intValue);
			}
			else
			{
				blnBetter = (objPlane.intValue > objBest.intValue) || (objPlane.intValue === objBest.intValue && objPlane.numFace > objBest.numFace);
			}
			if (blnBetter)
			{
				objBest = objPlane;
				objState.intBest = intX;
			}
		}
		objState.blnDone = true;
		if (objBest !== null)
		{
			objState.intMove = objState.arrX[objState.intBest].intCode;
			objState.intValue = objBest.intValue;
			strLine = '  ' + objState.arrX[objState.intBest].strText + ' (' + slotText(objState.arrX[objState.intBest].intSlot) + ') = ' + m_arrNames[objBest.intValue] + ', face ' + objBest.numFace.toFixed(3);
			if (objBest.intWitness >= 0)
			{
				objReply = objState.arrY[objState.intBest][objBest.intWitness];
				m_arrCauses[objReply.intSlot]++;
				strLine += ': held there by ' + objReply.strText + ' (' + slotText(objReply.intSlot) + ')';
				strLine += (objBest.intAnswer >= 0) ? (', my best answer ' + objState.arrZ[objState.intBest][objBest.intWitness][objBest.intAnswer].strText + ' (' + slotText(objState.arrZ[objState.intBest][objBest.intWitness][objBest.intAnswer].intSlot) + ')') : ', which leaves me no move';
			}
			else
			{
				strLine += ': ' + objBest.strNote;
			}
			objState.arrLines.push(strLine);
			m_objChess.push(objState.intMove);
			for (intY = 0; intY < objState.arrY[objState.intBest].length; intY++)
			{
				m_objChess.push(objState.arrY[objState.intBest][intY].intCode);
				arrKeys.push(key());
				arrReplies.push(objState.arrY[objState.intBest][intY].strText);
				m_objChess.pop();
			}
			m_objChess.pop();
			m_arrPredictions[m_objChess.side()] = { intPly: objState.intPly, intBase: objState.intBase, intMargin: objState.intMargin, intValue: objBest.intValue, strMove: objState.arrX[objState.intBest].strText, intWitness: objBest.intWitness, arrKeys: arrKeys, arrReplies: arrReplies };
		}
	}

	// the position as it counts for telling two apart: the board, the side to move, castling, en passant
	function key()
	{
		return m_objChess.fen().split(' ').slice(0, 4).join(' ');
	}

	// the moves at this ply into its buffer, the ones that take most first; returns the count
	function ordered(intPly_a)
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
			arrGains[intMove] = m_objChess.gain(arrMoves[intMove]);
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

	// the value for the side to move with the captures played out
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
		if (intBest < intBeta_a && intLeft_a > 0)
		{
			if (intBest > intAlpha)
			{
				intAlpha = intBest;
			}
			intCount = ordered(intPly_a);
			arrMoves = m_arrBuffers[intPly_a];
			arrGains = m_arrGains[intPly_a];
			blnGo = true;
			while (blnGo && intMove < intCount)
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

	// read one face: the worst reply's best answer with its cause, and the face's weighted value
	function readFace(intX_a)
	{
		var objState = m_objState;
		var objPlane = objState.arrPlanes[intX_a];
		var intWide = m_intWide;
		var intY;
		var intZ;
		var intCell;
		var intRow;
		var intRowAt;
		var numSum = 0;
		var numWeights = 0;
		var numWeight;

		if (objPlane.strNote === '')
		{
			objPlane.intValue = 3;
			for (intY = 0; intY < objState.arrY[intX_a].length; intY++)
			{
				intRow = -1;
				intRowAt = -1;
				for (intZ = 0; intZ < intWide; intZ++)
				{
					intCell = objState.arrCells[(intX_a * intWide + intY) * intWide + intZ];
					if (intCell <= 2)
					{
						numWeight = m_arrWeights[intY] * m_arrWeights[intZ];
						numSum += numWeight * intCell;
						numWeights += numWeight;
						if (intCell > intRow)
						{
							intRow = intCell;
							intRowAt = intZ;
						}
					}
				}
				if (intRow < 0)
				{
					// no answer to this reply: its row was filled with one value when it was made
					intRow = objState.arrRowValue[intX_a * intWide + intY];
					numWeight = m_arrWeights[intY] * m_arrWeights[0];
					numSum += numWeight * intRow;
					numWeights += numWeight;
				}
				if (intRow < objPlane.intValue)
				{
					objPlane.intValue = intRow;
					objPlane.intWitness = intY;
					objPlane.intAnswer = intRowAt;
				}
			}
			objPlane.numFace = (numWeights > 0) ? (numSum / numWeights) : 1;
		}
	}

	// has the side to move any move at all
	function replies(intPly_a)
	{
		var arrMoves = buffer(intPly_a);
		var intCount = m_objChess.pseudo(arrMoves);
		var intMove = 0;
		var blnResult = false;

		while (!blnResult && intMove < intCount)
		{
			m_objChess.push(arrMoves[intMove]);
			blnResult = m_objChess.safe();
			m_objChess.pop();
			intMove++;
		}

		return blnResult;
	}

	// a slot as text: its id and what it is now
	function slotText(intSlot_a)
	{
		return '#' + intSlot_a + ' ' + m_arrKinds[m_objChess.piece(intSlot_a).intStatus];
	}

	function trit(intValue_a, intBase_a, intMargin_a)
	{
		return (intValue_a > intBase_a + intMargin_a) ? 2 : ((intValue_a < intBase_a - intMargin_a) ? 0 : 1);
	}

	// one unit of work: one of my moves against one reply, all my answers to it measured
	function unit()
	{
		var objState = m_objState;
		var intWide = m_intWide;
		var intX = objState.intX;
		var intY = objState.intY;
		var objPlane;
		var arrZ;
		var intZ;
		var blnCheck;

		if (intX >= objState.arrX.length)
		{
			finish();
		}
		else
		{
			objPlane = objState.arrPlanes[intX];
			m_objChess.push(objState.arrX[intX].intCode);
			if (objState.arrY[intX] === null)
			{
				objState.arrY[intX] = candidates(1, false);
				if (objState.arrY[intX].length === 0)
				{
					blnCheck = m_objChess.check();
					objPlane.intValue = blnCheck ? 2 : 1;
					objPlane.numFace = objPlane.intValue;
					objPlane.strNote = blnCheck ? 'it is mate' : 'it is stalemate';
				}
			}
			if (intY < objState.arrY[intX].length)
			{
				m_objChess.push(objState.arrY[intX][intY].intCode);
				arrZ = candidates(2, false);
				objState.arrZ[intX][intY] = arrZ;
				if (arrZ.length === 0)
				{
					objState.arrRowValue[intX * intWide + intY] = m_objChess.check() ? 0 : 1;
				}
				for (intZ = 0; intZ < arrZ.length; intZ++)
				{
					m_objChess.push(arrZ[intZ].intCode);
					objState.arrCells[(intX * intWide + intY) * intWide + intZ] = trit(-quiet(-m_intInfinity, m_intInfinity, 3, m_intQuietDepth), objState.intBase, objState.intMargin);
					objState.intMeasured++;
					m_objChess.pop();
				}
				m_objChess.pop();
				objState.intY++;
			}
			m_objChess.pop();
			if (objState.intY >= objState.arrY[intX].length)
			{
				readFace(intX);
				objPlane.blnRead = true;
				objState.intX++;
				objState.intY = 0;
			}
		}
		objState.intNodes = m_intNodes;
	}

	// one block for each of my moves; in it a line is one reply and its squares are my answers
	this.draw = function(objContext_a, intWidth_a, intHeight_a)
	{
		var objState = m_objState;
		var arrColours = ['#a63a30', '#8d7d36', '#2f8a4a'];
		var intWide = m_intWide;
		var intAcross = (intWide > 9) ? 4 : 3;
		var intTop = 18;
		var intPlaneW = Math.floor((intWidth_a - 8) / intAcross);
		var intPlaneH = Math.floor((intHeight_a - intTop) / intAcross);
		var intCell = Math.max(2, Math.floor(Math.min(intPlaneW / (intWide + 9), (intPlaneH - 14) / (intWide + 0.5))));
		var intX;
		var intY;
		var intZ;
		var intLeft;
		var intUp;
		var intState;
		var objPlane;
		var strTitle;

		objContext_a.fillStyle = '#0e1116';
		objContext_a.fillRect(0, 0, intWidth_a, intHeight_a);
		objContext_a.textBaseline = 'middle';
		objContext_a.textAlign = 'left';
		objContext_a.font = '12px sans-serif';
		objContext_a.fillStyle = '#c9d2de';
		objContext_a.fillText(objState.intMeasured + ' cells measured' + (objState.blnDone ? ': every face read' : ''), 4, 9);
		objContext_a.font = '11px monospace';
		for (intX = 0; intX < objState.arrX.length; intX++)
		{
			intLeft = 4 + (intX % intAcross) * intPlaneW;
			intUp = intTop + Math.floor(intX / intAcross) * intPlaneH;
			objPlane = objState.arrPlanes[intX];
			strTitle = objState.arrX[intX].strText + ' #' + objState.arrX[intX].intSlot;
			if (objPlane.blnRead || objPlane.strNote !== '')
			{
				strTitle += ' ' + m_arrNames[objPlane.intValue] + ' ' + objPlane.numFace.toFixed(2);
			}
			objContext_a.fillStyle = (objState.blnDone && intX === objState.intBest) ? '#ffffff' : ((intX === objState.intX && !objState.blnDone) ? '#e8d27a' : '#8f9cae');
			objContext_a.fillText(strTitle, intLeft, intUp + 6);
			intUp += 14;
			for (intY = 0; intY < intWide; intY++)
			{
				for (intZ = 0; intZ < intWide; intZ++)
				{
					intState = objState.arrCells[(intX * intWide + intY) * intWide + intZ];
					if (intState <= 2)
					{
						objContext_a.fillStyle = arrColours[intState];
						objContext_a.fillRect(intLeft + intZ * intCell, intUp + intY * intCell, intCell - 1, intCell - 1);
					}
					else if (objState.arrY[intX] === null || (intY < objState.arrY[intX].length && objState.arrZ[intX][intY] === null))
					{
						objContext_a.fillStyle = '#566377';
						objContext_a.fillRect(intLeft + intZ * intCell, intUp + intY * intCell, intCell - 1, intCell - 1);
					}
				}
				if (objPlane.blnRead && objPlane.intWitness === intY)
				{
					// the cause: the reply that holds this face where it is, its piece, and my answer to it
					objContext_a.strokeStyle = '#ffffff';
					objContext_a.lineWidth = 1;
					objContext_a.strokeRect(intLeft - 1.5, intUp + intY * intCell - 1.5, intWide * intCell + 2, intCell + 2);
					objContext_a.fillStyle = '#c9d2de';
					objContext_a.fillText(objState.arrY[intX][intY].strText + ' #' + objState.arrY[intX][intY].intSlot, intLeft + (intWide + 1) * intCell, intUp + intY * intCell + Math.floor(intCell / 2));
				}
			}
		}
	};

	// each face as a line of a table, the pieces most often the cause, the count of the predictions checked
	this.html = function()
	{
		var objState = m_objState;
		var strHtml = '<table class="gsTable"><tr><th class="gsCell">my move</th><th class="gsCell">piece</th><th class="gsCell">read as</th><th class="gsCell">face</th><th class="gsCell">held there by</th><th class="gsCell">its piece</th><th class="gsCell">my answer</th></tr>';
		var intX;
		var objPlane;
		var objReply;
		var arrOften = [];
		var intSlot;
		var strOften = '';

		for (intX = 0; intX < objState.arrX.length; intX++)
		{
			objPlane = objState.arrPlanes[intX];
			strHtml += '<tr><td class="gsCell">' + objState.arrX[intX].strText + ((objState.blnDone && intX === objState.intBest) ? ' *' : '') + '</td><td class="gsCell">' + slotText(objState.arrX[intX].intSlot) + '</td>';
			if (objPlane.strNote !== '')
			{
				strHtml += '<td class="gsCell">' + m_arrNames[objPlane.intValue] + '</td><td class="gsCell"></td><td class="gsCell">' + objPlane.strNote + '</td><td class="gsCell"></td><td class="gsCell"></td>';
			}
			else if (!objPlane.blnRead)
			{
				strHtml += '<td class="gsCell">unknown</td><td class="gsCell"></td><td class="gsCell"></td><td class="gsCell"></td><td class="gsCell"></td>';
			}
			else
			{
				objReply = objState.arrY[intX][objPlane.intWitness];
				strHtml += '<td class="gsCell">' + m_arrNames[objPlane.intValue] + '</td><td class="gsCell">' + objPlane.numFace.toFixed(3) + '</td><td class="gsCell">' + objReply.strText + '</td><td class="gsCell">' + slotText(objReply.intSlot) + '</td><td class="gsCell">' + ((objPlane.intAnswer >= 0) ? objState.arrZ[intX][objPlane.intWitness][objPlane.intAnswer].strText : 'none') + '</td>';
			}
			strHtml += '</tr>';
		}
		strHtml += '</table>';
		for (intSlot = 0; intSlot < 32; intSlot++)
		{
			if (m_arrCauses[intSlot] > 0)
			{
				arrOften.push({ intSlot: intSlot, intCount: m_arrCauses[intSlot] });
			}
		}
		arrOften.sort(function(objA_a, objB_a)
		{
			return objB_a.intCount - objA_a.intCount;
		});
		for (intSlot = 0; intSlot < arrOften.length && intSlot < 6; intSlot++)
		{
			strOften += ((intSlot > 0) ? ', ' : '') + slotText(arrOften[intSlot].intSlot) + ' x' + arrOften[intSlot].intCount;
		}
		strHtml += '<div class="gsLevelLine">' + objState.intMeasured + ' cells measured, ' + objState.intNodes + ' nodes; axis: ' + m_strPick + ', face read by: ' + m_strRead + '</div>';
		strHtml += '<div class="gsLevelLine">pieces most often the cause so far: ' + ((strOften === '') ? 'none yet' : strOften) + '</div>';
		strHtml += '<div class="gsLevelLine">predictions checked ' + m_objTally.intChecked + ': the reply was one of those looked at in ' + m_objTally.intCovered + ', the one named in ' + m_objTally.intExpected + '; held ' + m_objTally.intHeld + ', better ' + m_objTally.intBetter + ', worse ' + m_objTally.intWorse + '</div>';
		strHtml += '<div class="gsLevelLine">Picture: one block is one of my moves (with its piece\'s id); in it a line is one reply, its squares my answers: red, olive, green for loses, even, wins; grey not yet measured. After the move: how the face reads and its weighted value (0 to 2). White frame: the reply that holds the face where it is, with its piece\'s id.</div>';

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
		return { intMove: m_objState.intMove, intScore: m_objState.intBase + (m_objState.intValue - 1) * m_objState.intMargin, intNodes: m_objState.intNodes, intReach: 3 };
	};

	// { intMargin: 60, intPly }. The depth is the three levels: intPlies is not used.
	this.start = function(objOptions_a)
	{
		var objOptions = objOptions_a || {};
		var intWide = m_intWide;
		var arrCells = new Uint8Array(intWide * intWide * intWide);
		var arrPlanes = [];
		var arrY = [];
		var arrZ = [];
		var intX;
		var intY;
		var intBase;
		var objPrediction = m_arrPredictions[m_objChess.side()];
		var arrLines = [];

		m_intNodes = 0;
		intBase = quiet(-m_intInfinity, m_intInfinity, 0, m_intQuietDepth);
		if (objPrediction !== null)
		{
			if (objOptions.intPly !== undefined && objOptions.intPly === objPrediction.intPly + 2)
			{
				arrLines.push(checkPrediction(objPrediction, intBase));
			}
			m_arrPredictions[m_objChess.side()] = null;
		}
		for (intX = 0; intX < arrCells.length; intX++)
		{
			arrCells[intX] = m_intUnknown;
		}
		for (intX = 0; intX < intWide; intX++)
		{
			arrZ.push([]);
			for (intY = 0; intY < intWide; intY++)
			{
				arrZ[intX].push(null);
			}
			arrPlanes.push({ blnRead: false, intValue: 1, intWitness: -1, intAnswer: -1, numFace: 1, strNote: '' });
			arrY.push(null);
		}
		m_objState = {
			intMargin: (objOptions.intMargin === undefined) ? 60 : objOptions.intMargin,
			intPly: (objOptions.intPly === undefined) ? -1 : objOptions.intPly,
			intBase: intBase,
			arrX: candidates(0, true),
			arrY: arrY,
			arrZ: arrZ,
			arrCells: arrCells,
			arrRowValue: new Uint8Array(intWide * intWide),
			arrPlanes: arrPlanes,
			arrLines: arrLines,
			intX: 0,
			intY: 0,
			intBest: -1,
			intMove: -1,
			intValue: 1,
			intMeasured: 0,
			intNodes: m_intNodes,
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

		while (blnGo)
		{
			unit();
			if (m_objState.blnDone)
			{
				blnGo = false;
			}
			else if (numMilliseconds_a !== undefined && (numMilliseconds_a <= 1 || (new Date().getTime() - numStart) >= numMilliseconds_a))
			{
				blnGo = false;
			}
		}

		return m_objState.blnDone;
	};

	// the count of the predictions checked so far, and for each of the 32 slots how often it was the cause
	this.tally = function()
	{
		return { intChecked: m_objTally.intChecked, intCovered: m_objTally.intCovered, intExpected: m_objTally.intExpected, intHeld: m_objTally.intHeld, intBetter: m_objTally.intBetter, intWorse: m_objTally.intWorse, arrCauses: m_arrCauses };
	};

	for (m_intSlot = 0; m_intSlot < 32; m_intSlot++)
	{
		m_arrCauses.push(0);
	}
	for (m_intSlot = 0; m_intSlot < m_intWide; m_intSlot++)
	{
		m_arrWeights.push((strRead_a === 'place') ? Math.pow(3, m_intWide - 1 - m_intSlot) : (m_intWide - m_intSlot));
	}
}

// one variant: its name is faces- then what is on an axis, then how a face is read
function jchessFacesRegister(strPick_a, strRead_a, strNote_a)
{
	jchessMethodRegister({
		strName: 'faces-' + strPick_a + '-' + strRead_a,
		strTitle: 'faces: ' + strPick_a + ', ' + strRead_a,
		strNote: strNote_a,
		create: function(objChess_a) { return new JChessFaces(objChess_a, strPick_a, strRead_a); }
	});
}

jchessFacesRegister('moves', 'trit', 'The 9 best moves on each axis, a face read as the worst reply\'s best answer: the collapse with every cell measured.');
jchessFacesRegister('moves', 'weight', 'The 9 best moves; equal faces parted by the weighted value of the face, first index heaviest.');
jchessFacesRegister('moves', 'place', 'The 9 best moves; equal faces parted by the face read as a number, each index worth 3 times the next.');
jchessFacesRegister('moves', 'face', 'The 9 best moves; the weighted value of the face alone decides.');
jchessFacesRegister('pieces9', 'trit', 'The best move of each of the best 9 pieces on each axis; read as the worst reply\'s best answer.');
jchessFacesRegister('pieces9', 'weight', 'The best move of each of the best 9 pieces; equal faces parted by the weighted value.');
jchessFacesRegister('pieces16', 'trit', 'The best move of every piece that can move (up to 16); read as the worst reply\'s best answer.');
jchessFacesRegister('pieces16', 'weight', 'The best move of every piece that can move (up to 16); equal faces parted by the weighted value.');
