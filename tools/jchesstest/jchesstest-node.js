// jchesstest-node.js - runs the regression test under node. The engine and the test are plain scripts,
// so this reads the two files and runs them as scripts, the way a page's <script> tags would.
// © 2026 Cyborg Unicorn Pty Ltd

var objFs = require('fs');
var objPath = require('path');
var objVm = require('vm');

objVm.runInThisContext(objFs.readFileSync(objPath.join(__dirname, '..', '..', 'js', 'jchess.js'), 'utf8'), { filename: 'jchess.js' });
objVm.runInThisContext(objFs.readFileSync(objPath.join(__dirname, 'jchesstest.js'), 'utf8'), { filename: 'jchesstest.js' });

process.exitCode = jchessTest(function(strLine_a) { console.log(strLine_a); }) ? 0 : 1;
