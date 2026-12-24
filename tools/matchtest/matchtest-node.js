// matchtest-node.js - runs the method test and the matches under node. The scripts are plain, so this reads
// the files and runs them as scripts, the way a page's <script> tags would. The number of games for each
// pair is the first argument (default 12; 0 leaves the matches out); a method's name as the second (or two
// joined by +, or "" for all) plays only those pairs; milliseconds of work a move as the third gives every
// method that time in place of its fixed depth.
// © 2026 Cyborg Unicorn Pty Ltd

var objFs = require('fs');
var objPath = require('path');
var objVm = require('vm');
var arrFiles = [['..', '..', 'js', 'jchess.js'], ['..', '..', 'js', 'poc4.js'], ['..', '..', 'js', 'jchesscause.js'], ['..', '..', 'js', 'jchessmethods.js'], ['..', '..', 'js', 'plugins', 'jchessalphabeta.js'], ['..', '..', 'js', 'plugins', 'jchesscollapse.js'], ['..', '..', 'js', 'plugins', 'jchessfaces.js'], ['..', '..', 'js', 'plugins', 'jchesswave.js'], ['..', '..', 'js', 'jneuralnetwork.js'], ['..', '..', 'js', 'plugins', 'jchesslearneddata.js'], ['..', '..', 'js', 'plugins', 'jchesslearned.js'], ['..', '..', 'js', 'plugins', 'jchessmate.js'], ['matchtest.js']];
var intFile;
var fnLog = console.log;

// the cuboid library runs its own test when it loads: keep its lines out of this report
console.log = function() {};
for (intFile = 0; intFile < arrFiles.length; intFile++)
{
	objVm.runInThisContext(objFs.readFileSync(objPath.join.apply(objPath, [__dirname].concat(arrFiles[intFile])), 'utf8'), { filename: arrFiles[intFile][arrFiles[intFile].length - 1] });
}
console.log = fnLog;

process.exitCode = matchTest(function(strLine_a) { console.log(strLine_a); }, parseInt(process.argv[2] || '12', 10), process.argv[3], (process.argv[4] === undefined) ? undefined : parseInt(process.argv[4], 10)) ? 0 : 1;
