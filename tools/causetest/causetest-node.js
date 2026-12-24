// causetest-node.js - runs the predictor's test under node. The scripts are plain, so this reads the files
// and runs them as scripts, the way a page's <script> tags would. The number of games is the first
// argument (default 12).
// © 2026 Cyborg Unicorn Pty Ltd

var objFs = require('fs');
var objPath = require('path');
var objVm = require('vm');
var arrFiles = [['..', '..', 'js', 'jchess.js'], ['..', '..', 'js', 'poc4.js'], ['..', '..', 'js', 'jchesscause.js'], ['causetest.js']];
var intFile;
var fnLog = console.log;

// the library runs its own test when it loads: keep its lines out of this report
console.log = function() {};
for (intFile = 0; intFile < arrFiles.length; intFile++)
{
	objVm.runInThisContext(objFs.readFileSync(objPath.join.apply(objPath, [__dirname].concat(arrFiles[intFile])), 'utf8'), { filename: arrFiles[intFile][arrFiles[intFile].length - 1] });
}
console.log = fnLog;

process.exitCode = causeTest(function(strLine_a) { console.log(strLine_a); }, parseInt(process.argv[2] || '12', 10)) ? 0 : 1;
