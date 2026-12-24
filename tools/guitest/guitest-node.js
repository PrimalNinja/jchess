// guitest-node.js - opens game.htm in Chrome through playwright, plays a few moves by clicking the board,
// lets the engine answer, and fails on any page error. Screenshots go to the folder given (default: the
// system temporary folder).
// © 2026 Cyborg Unicorn Pty Ltd

var objPath = require('path');
var objOs = require('os');
var objPlaywright = require('playwright');

var strOut = process.argv[2] || objOs.tmpdir();
var strChrome = process.env.CHROME_PATH || '/usr/bin/google-chrome';
var strPage = 'file://' + objPath.join(__dirname, '..', '..', 'game.htm');
var arrErrors = [];

function squarePoint(objBox_a, strSquare_a)
{
	var numCell = objBox_a.width / 8;
	var intFile = strSquare_a.charCodeAt(0) - 97;
	var intRank = strSquare_a.charCodeAt(1) - 49;

	return { x: objBox_a.x + (intFile + 0.5) * numCell, y: objBox_a.y + (7 - intRank + 0.5) * numCell };
}

async function clickSquare(objPage_a, strSquare_a)
{
	var objBox = await objPage_a.locator('#jchessgame .geBoard').boundingBox();
	var objPoint = squarePoint(objBox, strSquare_a);

	await objPage_a.mouse.click(objPoint.x, objPoint.y);
}

async function waitForTurn(objPage_a, strText_a)
{
	await objPage_a.waitForFunction(function(strWanted_a)
	{
		return document.querySelector('#jchessgame .geStatus').textContent.indexOf(strWanted_a) >= 0;
	}, strText_a, { timeout: 120000 });
}

// a new game with the person playing white, whichever side they had
async function playWhite(objPage_a)
{
	var strStatus;

	await objPage_a.click('#jchessgame .geNew');
	await objPage_a.waitForTimeout(200);
	strStatus = await objPage_a.locator('#jchessgame .geStatus').textContent();
	if (strStatus.indexOf('white to move: click') < 0)
	{
		await objPage_a.click('#jchessgame .geSwap');
		await objPage_a.click('#jchessgame .geNew');
	}
	await waitForTurn(objPage_a, 'white to move: click');
}

async function run()
{
	var objBrowser = await objPlaywright.chromium.launch({ executablePath: strChrome, args: ['--no-sandbox', '--allow-file-access-from-files'] });
	var objPage = await objBrowser.newPage({ viewport: { width: 1920, height: 1080 } });
	var objBox;
	var strLog;
	var strWatch;
	var objDownloadWait;
	var objDownload;

	objPage.on('pageerror', function(objError_a) { arrErrors.push('pageerror: ' + objError_a.message); });
	objPage.on('console', function(objMessage_a) { if (objMessage_a.type() === 'error') { arrErrors.push('console: ' + objMessage_a.text()); } });

	await objPage.goto(strPage);
	await waitForTurn(objPage, 'white to move');
	await objPage.screenshot({ path: objPath.join(strOut, 'gui-1-start.png') });

	// the person plays e2e4; the engine answers
	await clickSquare(objPage, 'e2');
	await objPage.screenshot({ path: objPath.join(strOut, 'gui-2-selected.png') });
	await clickSquare(objPage, 'e4');
	await objPage.waitForTimeout(400);
	await objPage.screenshot({ path: objPath.join(strOut, 'gui-3-searching.png') });
	await waitForTurn(objPage, 'white to move');
	await objPage.screenshot({ path: objPath.join(strOut, 'gui-4-answered.png') });

	// hover the slot grid, take back, swap sides, then let the engine play both for a while
	objBox = await objPage.locator('#jchessgame .geSlots').boundingBox();
	await objPage.mouse.move(objBox.x + 30, objBox.y + 40);
	await objPage.mouse.move(objBox.x + 60, objBox.y + 30);
	await objPage.click('#jchessgame .geUndo');
	await waitForTurn(objPage, 'white to move');
	await objPage.click('#jchessgame .geSwap');
	await waitForTurn(objPage, 'black to move');
	await objPage.screenshot({ path: objPath.join(strOut, 'gui-5-swapped.png') });
	await objPage.selectOption('#jchessgame .gePlies', '3');
	await objPage.check('#jchessgame .geCut');
	await objPage.click('#jchessgame .geAuto');
	await objPage.waitForTimeout(20000);
	await objPage.screenshot({ path: objPath.join(strOut, 'gui-6-auto.png') });
	await objPage.click('#jchessgame .geAuto');
	await objPage.waitForTimeout(500);

	// the nonoid predictor as the mode: a move by the person, the prediction, then the engine on both sides
	await objPage.selectOption('#jchessgame .geWhite', 'cause');
	await objPage.selectOption('#jchessgame .geBlack', 'cause');
	await playWhite(objPage);
	await clickSquare(objPage, 'd2');
	await clickSquare(objPage, 'd4');
	await objPage.waitForTimeout(700);
	await objPage.screenshot({ path: objPath.join(strOut, 'gui-9-predicting.png') });
	await waitForTurn(objPage, 'white to move');
	objBox = await objPage.locator('#jchessgame .geSlots').boundingBox();
	await objPage.mouse.move(objBox.x + 40, objBox.y + 60);
	await objPage.screenshot({ path: objPath.join(strOut, 'gui-10-predicted.png') });
	await objPage.click('#jchessgame .geAuto');
	await objPage.waitForTimeout(25000);
	await objPage.screenshot({ path: objPath.join(strOut, 'gui-11-predictor-auto.png') });
	await objPage.click('#jchessgame .geAuto');
	await objPage.waitForTimeout(500);
	await objPage.click('#jchessgame .geUndo');
	await objPage.waitForTimeout(500);
	strLog = await objPage.locator('#jchessgame .geLog').textContent();
	if (strLog.indexOf('prediction: ') < 0 || strLog.indexOf('cause strength') < 0)
	{
		arrErrors.push('the predictor left no prediction lines in the log');
	}

	// a plugin method (alpha-beta) against the predictor, then a match between them
	await objPage.selectOption('#jchessgame .geWhite', 'alphabeta');
	await objPage.selectOption('#jchessgame .geBlack', 'cause');
	await objPage.selectOption('#jchessgame .gePlies', '4');
	await objPage.selectOption('#jchessgame .gePace', 'full');
	await playWhite(objPage);
	await objPage.click('#jchessgame .geAuto');
	await objPage.waitForTimeout(8000);
	await objPage.screenshot({ path: objPath.join(strOut, 'gui-12-alphabeta.png') });
	await objPage.click('#jchessgame .geAuto');
	await objPage.waitForTimeout(500);
	await objPage.click('#jchessgame .geMatch');
	await objPage.waitForFunction(function()
	{
		return document.querySelector('#jchessgame .geLog').textContent.indexOf('match so far') >= 0;
	}, null, { timeout: 240000 });
	await objPage.screenshot({ path: objPath.join(strOut, 'gui-13-match.png') });
	await objPage.click('#jchessgame .geMatch');
	await objPage.waitForTimeout(500);

	// the nonoid collapse on both sides: watched part way through a move, then left to play
	await objPage.click('#jchessgame .geNew');
	await objPage.selectOption('#jchessgame .geWhite', 'collapse');
	await objPage.selectOption('#jchessgame .geBlack', 'collapse');
	await objPage.selectOption('#jchessgame .gePace', 'slow');
	await playWhite(objPage);
	await objPage.click('#jchessgame .geAuto');
	await objPage.waitForTimeout(2500);
	await objPage.screenshot({ path: objPath.join(strOut, 'gui-14-collapse-part.png') });
	await objPage.selectOption('#jchessgame .gePace', 'watch');
	await objPage.waitForFunction(function()
	{
		return document.querySelector('#jchessgame .geLog').textContent.indexOf('check of ') >= 0;
	}, null, { timeout: 60000 });
	await objPage.waitForTimeout(3000);
	await objPage.screenshot({ path: objPath.join(strOut, 'gui-15-collapse.png') });
	await objPage.click('#jchessgame .geAuto');
	await objPage.waitForTimeout(500);
	strLog = await objPage.textContent('#jchessgame .geLog');
	if (strLog.indexOf('cells measured of') < 0 || strLog.indexOf('held there by') < 0)
	{
		arrErrors.push('the collapse left no cause lines in the log');
	}
	// the wave on both sides, with enough memory for three moves deep: part way down, then after a reposition
	await objPage.click('#jchessgame .geNew');
	await objPage.selectOption('#jchessgame .geWhite', 'wave');
	await objPage.selectOption('#jchessgame .geBlack', 'wave');
	await objPage.selectOption('#jchessgame .geGuard', '16');
	await objPage.selectOption('#jchessgame .gePace', 'slow');
	await playWhite(objPage);
	await objPage.click('#jchessgame .geAuto');
	await objPage.waitForTimeout(1200);
	await objPage.screenshot({ path: objPath.join(strOut, 'gui-17-wave-part.png') });
	await objPage.selectOption('#jchessgame .gePace', 'watch');
	await objPage.waitForFunction(function()
	{
		return document.querySelector('#jchessgame .geLog').textContent.indexOf('carried over from the last move') >= 0;
	}, null, { timeout: 120000 });
	await objPage.screenshot({ path: objPath.join(strOut, 'gui-18-wave.png') });
	await objPage.click('#jchessgame .geAuto');
	await objPage.waitForTimeout(3000);
	await objPage.selectOption('#jchessgame .geGuard', '1');

	// the learned player against the mate solver, then the wave parted by learned weight for a move
	await objPage.click('#jchessgame .geNew');
	await objPage.selectOption('#jchessgame .geWhite', 'learned');
	await objPage.selectOption('#jchessgame .geBlack', 'mate');
	await objPage.selectOption('#jchessgame .gePace', 'watch');
	await playWhite(objPage);
	await objPage.click('#jchessgame .geAuto');
	await objPage.waitForFunction(function()
	{
		var strLog = document.querySelector('#jchessgame .geLog').textContent;

		return strLog.split(': pattern ').length > 4 && strLog.indexOf('handed to alpha-beta') >= 0;
	}, null, { timeout: 60000 });
	await objPage.click('#jchessgame .geAuto');
	await objPage.waitForTimeout(1500);
	await objPage.screenshot({ path: objPath.join(strOut, 'gui-19-learned.png') });
	await objPage.click('#jchessgame .geNew');
	await objPage.selectOption('#jchessgame .geWhite', 'wave-learned');
	await objPage.selectOption('#jchessgame .geBlack', 'collapse-learned');
	await playWhite(objPage);
	await objPage.click('#jchessgame .geAuto');
	await objPage.waitForFunction(function()
	{
		return document.querySelector('#jchessgame .geLog').textContent.split('check of ').length > 3;
	}, null, { timeout: 120000 });
	await objPage.screenshot({ path: objPath.join(strOut, 'gui-20-wave-learned.png') });
	await objPage.click('#jchessgame .geAuto');
	await objPage.waitForTimeout(3000);

	// a match of a number of games typed in: 14, which goes past the 6 listed openings to made ones
	await objPage.click('#jchessgame .geNew');
	await objPage.selectOption('#jchessgame .geWhite', 'learned');
	await objPage.selectOption('#jchessgame .geBlack', 'learned');
	await objPage.selectOption('#jchessgame .gePace', 'full');
	await objPage.fill('#jchessgame .geGames', '14');
	await objPage.click('#jchessgame .geMatch');
	await objPage.waitForTimeout(300);
	strLog = await objPage.textContent('#jchessgame .geLog');
	if (strLog.indexOf('14 games from 7 openings') < 0)
	{
		arrErrors.push('the match did not take the number of games typed in');
	}
	await objPage.waitForFunction(function()
	{
		return document.querySelector('#jchessgame .geLog').textContent.indexOf('match game 14 of 14: ') >= 0 && document.querySelector('#jchessgame .geMatch').textContent === 'Match';
	}, null, { timeout: 300000 });
	await objPage.screenshot({ path: objPath.join(strOut, 'gui-21-games.png') });
	await objPage.fill('#jchessgame .geGames', '12');

	// the learned weight watching: it learns from a game it is not in, keeps it over a reload, saves, loads
	await objPage.click('#jchessgame .geNew');
	await objPage.click('#jchessgame .geWatchReset');
	await objPage.selectOption('#jchessgame .geWatchMode', 'every');
	await objPage.selectOption('#jchessgame .geWhite', 'tree');
	await objPage.selectOption('#jchessgame .geBlack', 'alphabeta');
	await objPage.selectOption('#jchessgame .gePlies', '2');
	await objPage.selectOption('#jchessgame .gePace', 'full');
	await playWhite(objPage);
	await objPage.click('#jchessgame .geAuto');
	await objPage.waitForFunction(function()
	{
		return parseInt(document.querySelector('#jchessgame .geWatchStatus').textContent.split('; ')[1], 10) >= 6;
	}, null, { timeout: 60000 });
	await objPage.click('#jchessgame .geAuto');
	await objPage.waitForTimeout(800);
	strWatch = await objPage.textContent('#jchessgame .geWatchStatus');
	await objPage.screenshot({ path: objPath.join(strOut, 'gui-22-watcher.png') });
	objDownloadWait = objPage.waitForEvent('download');
	await objPage.click('#jchessgame .geWatchSave');
	objDownload = await objDownloadWait;
	await objDownload.saveAs(objPath.join(strOut, 'saved-' + objDownload.suggestedFilename()));
	await objPage.reload();
	await objPage.waitForTimeout(1500);
	if ((await objPage.textContent('#jchessgame .geWatchStatus')) !== strWatch || (await objPage.inputValue('#jchessgame .geWatchMode')) !== 'every')
	{
		arrErrors.push('what the watcher learned was not kept over a reload: ' + strWatch + ' / ' + (await objPage.textContent('#jchessgame .geWatchStatus')));
	}
	await objPage.click('#jchessgame .geWatchReset');
	if ((await objPage.textContent('#jchessgame .geWatchStatus')).indexOf('; 0 positions learned here') < 0)
	{
		arrErrors.push('As supplied did not put the watcher back');
	}
	await objPage.setInputFiles('#jchessgame .geWatchFile', objPath.join(strOut, 'saved-' + objDownload.suggestedFilename()));
	await objPage.waitForTimeout(1500);
	if ((await objPage.textContent('#jchessgame .geWatchStatus')).split(';')[0] !== strWatch.split(';')[0] || objDownload.suggestedFilename() !== 'jchesslearneddata.js')
	{
		arrErrors.push('the saved file did not load back to the same counts');
	}
	await objPage.click('#jchessgame .geWatchReset');

	// two of the faces variants against each other
	await objPage.click('#jchessgame .geNew');
	await objPage.selectOption('#jchessgame .geWhite', 'faces-pieces16-weight');
	await objPage.selectOption('#jchessgame .geBlack', 'faces-moves-place');
	await objPage.selectOption('#jchessgame .gePace', 'watch');
	await playWhite(objPage);
	await objPage.click('#jchessgame .geAuto');
	await objPage.waitForFunction(function()
	{
		return document.querySelector('#jchessgame .geLog').textContent.split('check of ').length > 6;
	}, null, { timeout: 60000 });
	await objPage.screenshot({ path: objPath.join(strOut, 'gui-16-faces.png') });
	await objPage.click('#jchessgame .geAuto');
	await objPage.waitForTimeout(500);
	await objPage.selectOption('#jchessgame .gePace', 'full');
	await objPage.selectOption('#jchessgame .geWhite', 'tree');
	await objPage.selectOption('#jchessgame .geBlack', 'tree');
	await objPage.selectOption('#jchessgame .gePlies', '3');
	await objPage.selectOption('#jchessgame .gePace', 'watch');

	// promotion: the status the pawn takes is asked for
	await playWhite(objPage);
	await objPage.evaluate(function() { window.g_objJChessGame.fen('8/P6k/8/8/8/8/8/K7 w - - 0 1'); });
	await waitForTurn(objPage, 'white to move');
	await clickSquare(objPage, 'a7');
	await clickSquare(objPage, 'a8');
	await objPage.click('#jchessgame .gePromoteTo[data-extent="5"]');
	await objPage.waitForTimeout(300);
	strLog = await objPage.locator('#jchessgame .geLog').textContent();
	if (strLog.indexOf('pawn -> knight') < 0)
	{
		arrErrors.push('promotion to knight not in the log');
	}
	await waitForTurn(objPage, 'white to move');
	await objPage.screenshot({ path: objPath.join(strOut, 'gui-8-promoted.png') });

	// playing black: the board is turned round, so the click is mirrored
	await playWhite(objPage);
	await objPage.click('#jchessgame .geSwap');
	await waitForTurn(objPage, 'black to move');
	await clickSquare(objPage, 'd2');		// e7 on a board turned round
	await clickSquare(objPage, 'd4');		// e5
	await objPage.waitForTimeout(300);
	strLog = await objPage.locator('#jchessgame .geLog').textContent();
	if (strLog.indexOf('e7e5') < 0)
	{
		arrErrors.push('black e7e5 by a mirrored click not in the log');
	}
	await waitForTurn(objPage, 'black to move');
	await objPage.click('#jchessgame .geSwap');
	await objPage.waitForTimeout(300);

	// a small window
	await objPage.setViewportSize({ width: 1100, height: 700 });
	await objPage.waitForTimeout(300);
	await objPage.click('#jchessgame .geNew');
	await waitForTurn(objPage, 'to move');
	await objPage.screenshot({ path: objPath.join(strOut, 'gui-7-small.png') });

	await objBrowser.close();

	if (arrErrors.length > 0)
	{
		console.log(arrErrors.join('\n'));
		console.log('FAILED: ' + arrErrors.length + ' page errors');
		process.exitCode = 1;
	}
	else
	{
		console.log('no page errors; screenshots in ' + strOut);
	}
}

run().catch(function(objError_a)
{
	console.log(arrErrors.join('\n'));
	console.log('FAILED: ' + objError_a.message);
	process.exit(1);
});
