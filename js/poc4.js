// Enhanced Cuboid CPU simulation with comprehensive instruction set
// For AI decision tree evaluation and parallel matrix operations

// Create flat cuboid with ternary values (0, 1, 2)
function createTernaryCuboid(size) {
  var total = size * size * size;
  var cuboid = new Array(total);
  for (var i = 0; i < total; i++) {
    cuboid[i] = Math.floor(Math.random() * 3); // Ternary: 0, 1, 2
  }
  return cuboid;
}

// Create metadata control block with face offsets and connectivity
function createControlBlock(size) {
  var faceSize = size * size;
  return {
    size: size,
    front: 0, // x=0
    back: (size - 1) * faceSize, // x=size-1
    left: 0, // y=0 (adjusted in getFace)
    right: (size - 1) * size, // y=size-1
    bottom: 0, // z=0
    top: size - 1, // z=size-1
    // N-cube-inspired connectivity: adjacent faces for data routing
    connections: {
      front: ['left', 'right', 'bottom', 'top'],
      back: ['left', 'right', 'bottom', 'top'],
      left: ['front', 'back', 'bottom', 'top'],
      right: ['front', 'back', 'bottom', 'top'],
      bottom: ['front', 'back', 'left', 'right'],
      top: ['front', 'back', 'left', 'right']
    },
    rotationState: { x: 0, y: 0, z: 0 } // Track cumulative rotations
  };
}

// Map 3D coordinates to 1D index
function getIndex(size, x, y, z) {
  return x * size * size + y * size + z;
}

// Map 1D index to 3D coordinates
function getCoords(size, index) {
  var x = Math.floor(index / (size * size));
  var y = Math.floor((index % (size * size)) / size);
  var z = index % size;
  return [x, y, z];
}

// Read from cuboid
function readCuboid(cuboid, size, x, y, z) {
  return cuboid[getIndex(size, x, y, z)];
}

// Write to cuboid with ternary constraint
function writeCuboid(cuboid, size, x, y, z, value) {
  cuboid[getIndex(size, x, y, z)] = value % 3; // Ensure ternary (0, 1, 2)
}

// Extract a face as a 2D array
function getFace(cuboid, controlBlock, faceType) {
  var size = controlBlock.size, face = [], i, j, idx;
  for (i = 0; i < size; i++) {
    face[i] = [];
    for (j = 0; j < size; j++) {
      if (faceType === 'front') {
        idx = controlBlock.front + i * size + j;
      } else if (faceType === 'back') {
        idx = controlBlock.back + i * size + j;
      } else if (faceType === 'left') {
        idx = getIndex(size, i, 0, j);
      } else if (faceType === 'right') {
        idx = getIndex(size, i, size - 1, j);
      } else if (faceType === 'bottom') {
        idx = getIndex(size, i, j, 0);
      } else { // top
        idx = getIndex(size, i, j, size - 1);
      }
      face[i][j] = cuboid[idx];
    }
  }
  return face;
}

// Get all 6 faces
function getFaces(cuboid, controlBlock) {
  return [
    getFace(cuboid, controlBlock, 'front'),
    getFace(cuboid, controlBlock, 'back'),
    getFace(cuboid, controlBlock, 'left'),
    getFace(cuboid, controlBlock, 'right'),
    getFace(cuboid, controlBlock, 'bottom'),
    getFace(cuboid, controlBlock, 'top')
  ];
}

// Comprehensive Instruction Set for Cuboid CPU

// Matrix Operations
function matrixAdd(face1, face2) {
  var size = face1.length, result = [], i, j;
  for (i = 0; i < size; i++) {
    result[i] = [];
    for (j = 0; j < size; j++) {
      result[i][j] = (face1[i][j] + face2[i][j]) % 3; // Ternary addition
    }
  }
  return result;
}

function matrixSubtract(face1, face2) {
  var size = face1.length, result = [], i, j;
  for (i = 0; i < size; i++) {
    result[i] = [];
    for (j = 0; j < size; j++) {
      result[i][j] = (face1[i][j] - face2[i][j] + 3) % 3; // Ternary subtraction
    }
  }
  return result;
}

function matrixMultiply(face1, face2) {
  var size = face1.length, result = [], i, j, k, sum;
  for (i = 0; i < size; i++) {
    result[i] = [];
    for (j = 0; j < size; j++) {
      sum = 0;
      for (k = 0; k < size; k++) {
        sum += face1[i][k] * face2[k][j];
      }
      result[i][j] = sum % 3; // Ternary result
    }
  }
  return result;
}

function scalarMultiply(face, scalar) {
  var size = face.length, result = [], i, j;
  for (i = 0; i < size; i++) {
    result[i] = [];
    for (j = 0; j < size; j++) {
      result[i][j] = (face[i][j] * scalar) % 3;
    }
  }
  return result;
}

// Face Evaluation Operations (for AI decision trees)
function faceSum(face) {
  var size = face.length, sum = 0, i, j;
  for (i = 0; i < size; i++) {
    for (j = 0; j < size; j++) {
      sum += face[i][j];
    }
  }
  return sum;
}

function faceMax(face) {
  var size = face.length, max = 0, i, j;
  for (i = 0; i < size; i++) {
    for (j = 0; j < size; j++) {
      if (face[i][j] > max) max = face[i][j];
    }
  }
  return max;
}

function faceCompare(face1, face2) {
  var sum1 = faceSum(face1), sum2 = faceSum(face2);
  return sum1 > sum2 ? 1 : (sum1 < sum2 ? -1 : 0);
}

// Rotation Operations
function rotateX(cuboid, size, degrees) {
  // 90-degree X rotation
  if (degrees % 90 !== 0) return cuboid; // Only support 90-degree increments
  
  var total = size * size * size;
  var result = new Array(total);
  for (var i = 0; i < total; i++) {
    var coords = getCoords(size, i);
    var x = coords[0], y = coords[1], z = coords[2];
    result[getIndex(size, x, size - 1 - z, y)] = cuboid[i];
  }
  return result;
}

function rotateY(cuboid, size, degrees) {
  // 90-degree Y rotation
  if (degrees % 90 !== 0) return cuboid;
  
  var total = size * size * size;
  var result = new Array(total);
  for (var i = 0; i < total; i++) {
    var coords = getCoords(size, i);
    var x = coords[0], y = coords[1], z = coords[2];
    result[getIndex(size, z, y, size - 1 - x)] = cuboid[i];
  }
  return result;
}

function rotateZ(cuboid, size, degrees) {
  // 90-degree Z rotation
  if (degrees % 90 !== 0) return cuboid;
  
  var total = size * size * size;
  var result = new Array(total);
  for (var i = 0; i < total; i++) {
    var coords = getCoords(size, i);
    var x = coords[0], y = coords[1], z = coords[2];
    result[getIndex(size, x, size - 1 - z, y)] = cuboid[i];
  }
  return result;
}

// State Transfer Operations
function transferRotationState(sourceCB, targetCB) {
  targetCB.rotationState.x = sourceCB.rotationState.x;
  targetCB.rotationState.y = sourceCB.rotationState.y;
  targetCB.rotationState.z = sourceCB.rotationState.z;
}

function cloneCuboid(cuboid, controlBlock) {
  var newCuboid = cuboid.slice(); // Shallow copy of array
  var newCB = JSON.parse(JSON.stringify(controlBlock)); // Deep copy of control block
  return { cuboid: newCuboid, controlBlock: newCB };
}

// Comprehensive Instruction Set
var CuboidInstructions = {
  // Matrix operations (operate on single faces)
  MADD: function(face1, face2) { return matrixAdd(face1, face2); },
  MSUB: function(face1, face2) { return matrixSubtract(face1, face2); },
  MMUL: function(face1, face2) { return matrixMultiply(face1, face2); },
  SMUL: function(face, scalar) { return scalarMultiply(face, scalar); },
  
  // Evaluation operations (for AI decision trees)
  FSUM: function(face) { return faceSum(face); },
  FMAX: function(face) { return faceMax(face); },
  FCMP: function(face1, face2) { return faceCompare(face1, face2); },
  
  // Cube operations (operate on entire cuboids)
  ROTX: function(cuboid, size, degrees) { return rotateX(cuboid, size, degrees); },
  ROTY: function(cuboid, size, degrees) { return rotateY(cuboid, size, degrees); },
  ROTZ: function(cuboid, size, degrees) { return rotateZ(cuboid, size, degrees); },
  
  // State operations
  XFER: function(sourceCB, targetCB) { transferRotationState(sourceCB, targetCB); },
  CLONE: function(cuboid, controlBlock) { return cloneCuboid(cuboid, controlBlock); }
};

// Stack for backtracking (AI decision trees)
function CuboidStack() {
  this.stack = [];
}

CuboidStack.prototype.push = function(cuboid, controlBlock) {
  var cloned = CuboidInstructions.CLONE(cuboid, controlBlock);
  this.stack.push(cloned);
};

CuboidStack.prototype.pop = function() {
  return this.stack.pop();
};

CuboidStack.prototype.depth = function() {
  return this.stack.length;
};

// AI Decision Tree Evaluation Engine
function evaluateDecisionTree(initialState, maxDepth) {
  var stack = new CuboidStack();
  var bestOutcome = -1;
  var bestPath = [];
  
  // Push initial state
  stack.push(initialState.cuboid, initialState.controlBlock);
  
  function explore(cuboid, controlBlock, depth, path) {
    if (depth >= maxDepth) {
      // Evaluate terminal state
      var faces = getFaces(cuboid, controlBlock);
      var totalScore = 0;
      for (var i = 0; i < faces.length; i++) {
        totalScore += CuboidInstructions.FSUM(faces[i]);
      }
      
      if (totalScore > bestOutcome) {
        bestOutcome = totalScore;
        bestPath = path.slice(); // Copy path
      }
      return;
    }
    
    // Generate 6 possible moves (one per face)
    var faces = getFaces(cuboid, controlBlock);
    for (var faceIdx = 0; faceIdx < faces.length; faceIdx++) {
      // Create new state by modifying face
      var newState = CuboidInstructions.CLONE(cuboid, controlBlock);
      var modifiedFace = CuboidInstructions.SMUL(faces[faceIdx], 2); // Example operation
      
      // Push state for backtracking
      stack.push(newState.cuboid, newState.controlBlock);
      path.push(faceIdx);
      
      // Recurse
      explore(newState.cuboid, newState.controlBlock, depth + 1, path);
      
      // Backtrack
      path.pop();
      stack.pop();
    }
  }
  
  explore(initialState.cuboid, initialState.controlBlock, 0, []);
  
  return {
    bestOutcome: bestOutcome,
    bestPath: bestPath,
    searchDepth: maxDepth
  };
}

// ---------------------------------------------------------------------------  // <--- NEW
// Extensions: any plane (not only the 6 outer faces), trit logic on faces,  // <--- NEW
// cuboid-with-cuboid operations, 3D transforms, and Forth-like stack words.  // <--- NEW
// Values stay ternary 0, 1, 2 throughout.  // <--- NEW
// ---------------------------------------------------------------------------  // <--- NEW

// Create a cuboid with every element set to one value  // <--- NEW
function createFilledCuboid(size, value) {  // <--- NEW
  var total = size * size * size;  // <--- NEW
  var cuboid = new Array(total);  // <--- NEW
  for (var i = 0; i < total; i++) {  // <--- NEW
    cuboid[i] = value % 3;  // <--- NEW
  }  // <--- NEW
  return cuboid;  // <--- NEW
}  // <--- NEW

// Extract any plane as a 2D array: axis 'x', 'y' or 'z', index 0..size-1  // <--- NEW
// 'x': face[i][j] = (index, i, j)   'y': face[i][j] = (i, index, j)   'z': face[i][j] = (i, j, index)  // <--- NEW
function getPlane(cuboid, controlBlock, axis, index) {  // <--- NEW
  var size = controlBlock.size, face = [], i, j, idx;  // <--- NEW
  for (i = 0; i < size; i++) {  // <--- NEW
    face[i] = [];  // <--- NEW
    for (j = 0; j < size; j++) {  // <--- NEW
      if (axis === 'x') {  // <--- NEW
        idx = getIndex(size, index, i, j);  // <--- NEW
      } else if (axis === 'y') {  // <--- NEW
        idx = getIndex(size, i, index, j);  // <--- NEW
      } else { // z  // <--- NEW
        idx = getIndex(size, i, j, index);  // <--- NEW
      }  // <--- NEW
      face[i][j] = cuboid[idx];  // <--- NEW
    }  // <--- NEW
  }  // <--- NEW
  return face;  // <--- NEW
}  // <--- NEW

// Write a 2D array back as a plane of the cuboid  // <--- NEW
function setPlane(cuboid, controlBlock, axis, index, face) {  // <--- NEW
  var size = controlBlock.size, i, j;  // <--- NEW
  for (i = 0; i < size; i++) {  // <--- NEW
    for (j = 0; j < size; j++) {  // <--- NEW
      if (axis === 'x') {  // <--- NEW
        writeCuboid(cuboid, size, index, i, j, face[i][j]);  // <--- NEW
      } else if (axis === 'y') {  // <--- NEW
        writeCuboid(cuboid, size, i, index, j, face[i][j]);  // <--- NEW
      } else { // z  // <--- NEW
        writeCuboid(cuboid, size, i, j, index, face[i][j]);  // <--- NEW
      }  // <--- NEW
    }  // <--- NEW
  }  // <--- NEW
  return cuboid;  // <--- NEW
}  // <--- NEW

// Apply a two-input trit function to every cell of two faces  // <--- NEW
function matrixCombine(face1, face2, fn) {  // <--- NEW
  var size = face1.length, result = [], i, j;  // <--- NEW
  for (i = 0; i < size; i++) {  // <--- NEW
    result[i] = [];  // <--- NEW
    for (j = 0; j < size; j++) {  // <--- NEW
      result[i][j] = fn(face1[i][j], face2[i][j]);  // <--- NEW
    }  // <--- NEW
  }  // <--- NEW
  return result;  // <--- NEW
}  // <--- NEW

// Trit logic: AND is the lesser, OR the greater, XOR the sum without carry,  // <--- NEW
// NOT swaps 0 and 2, consensus keeps a cell where both agree (else 1)  // <--- NEW
function tritAnd(a, b) { return a < b ? a : b; }  // <--- NEW
function tritOr(a, b) { return a > b ? a : b; }  // <--- NEW
function tritXor(a, b) { return (a + b) % 3; }  // <--- NEW
function tritSub(a, b) { return (a - b + 3) % 3; }  // <--- NEW
function tritConsensus(a, b) { return a === b ? a : 1; }  // <--- NEW

function matrixAnd(face1, face2) { return matrixCombine(face1, face2, tritAnd); }  // <--- NEW
function matrixOr(face1, face2) { return matrixCombine(face1, face2, tritOr); }  // <--- NEW
function matrixXor(face1, face2) { return matrixCombine(face1, face2, tritXor); }  // <--- NEW
function matrixConsensus(face1, face2) { return matrixCombine(face1, face2, tritConsensus); }  // <--- NEW

function matrixNot(face) {  // <--- NEW
  var size = face.length, result = [], i, j;  // <--- NEW
  for (i = 0; i < size; i++) {  // <--- NEW
    result[i] = [];  // <--- NEW
    for (j = 0; j < size; j++) {  // <--- NEW
      result[i][j] = 2 - face[i][j];  // <--- NEW
    }  // <--- NEW
  }  // <--- NEW
  return result;  // <--- NEW
}  // <--- NEW

// Transpose a face (rows become columns)  // <--- NEW
function matrixTranspose(face) {  // <--- NEW
  var size = face.length, result = [], i, j;  // <--- NEW
  for (i = 0; i < size; i++) {  // <--- NEW
    result[i] = [];  // <--- NEW
    for (j = 0; j < size; j++) {  // <--- NEW
      result[i][j] = face[j][i];  // <--- NEW
    }  // <--- NEW
  }  // <--- NEW
  return result;  // <--- NEW
}  // <--- NEW

// Face reads  // <--- NEW
function faceMin(face) {  // <--- NEW
  var size = face.length, min = 2, i, j;  // <--- NEW
  for (i = 0; i < size; i++) {  // <--- NEW
    for (j = 0; j < size; j++) {  // <--- NEW
      if (face[i][j] < min) min = face[i][j];  // <--- NEW
    }  // <--- NEW
  }  // <--- NEW
  return min;  // <--- NEW
}  // <--- NEW

function faceCount(face, value) {  // <--- NEW
  var size = face.length, count = 0, i, j;  // <--- NEW
  for (i = 0; i < size; i++) {  // <--- NEW
    for (j = 0; j < size; j++) {  // <--- NEW
      if (face[i][j] === value) count++;  // <--- NEW
    }  // <--- NEW
  }  // <--- NEW
  return count;  // <--- NEW
}  // <--- NEW

// Cuboid with cuboid: the same trit function over every element  // <--- NEW
function cuboidCombine(cuboid1, cuboid2, fn) {  // <--- NEW
  var total = cuboid1.length, result = new Array(total);  // <--- NEW
  for (var i = 0; i < total; i++) {  // <--- NEW
    result[i] = fn(cuboid1[i], cuboid2[i]);  // <--- NEW
  }  // <--- NEW
  return result;  // <--- NEW
}  // <--- NEW

function cuboidNot(cuboid) {  // <--- NEW
  var total = cuboid.length, result = new Array(total);  // <--- NEW
  for (var i = 0; i < total; i++) {  // <--- NEW
    result[i] = 2 - cuboid[i];  // <--- NEW
  }  // <--- NEW
  return result;  // <--- NEW
}  // <--- NEW

function cuboidCount(cuboid, value) {  // <--- NEW
  var count = 0;  // <--- NEW
  for (var i = 0; i < cuboid.length; i++) {  // <--- NEW
    if (cuboid[i] === value) count++;  // <--- NEW
  }  // <--- NEW
  return count;  // <--- NEW
}  // <--- NEW

// 3D transform: swap two axes of the cuboid (a mirror through the diagonal plane)  // <--- NEW
// axes is 'xy', 'xz' or 'yz'  // <--- NEW
function swapAxes(cuboid, size, axes) {  // <--- NEW
  var total = size * size * size;  // <--- NEW
  var result = new Array(total);  // <--- NEW
  for (var i = 0; i < total; i++) {  // <--- NEW
    var coords = getCoords(size, i);  // <--- NEW
    var x = coords[0], y = coords[1], z = coords[2];  // <--- NEW
    if (axes === 'xy') {  // <--- NEW
      result[getIndex(size, y, x, z)] = cuboid[i];  // <--- NEW
    } else if (axes === 'xz') {  // <--- NEW
      result[getIndex(size, z, y, x)] = cuboid[i];  // <--- NEW
    } else { // yz  // <--- NEW
      result[getIndex(size, x, z, y)] = cuboid[i];  // <--- NEW
    }  // <--- NEW
  }  // <--- NEW
  return result;  // <--- NEW
}  // <--- NEW

// Instruction set additions  // <--- NEW
CuboidInstructions.FILL = function(size, value) { return createFilledCuboid(size, value); };  // <--- NEW
CuboidInstructions.PLANE = function(cuboid, controlBlock, axis, index) { return getPlane(cuboid, controlBlock, axis, index); };  // <--- NEW
CuboidInstructions.SETP = function(cuboid, controlBlock, axis, index, face) { return setPlane(cuboid, controlBlock, axis, index, face); };  // <--- NEW
CuboidInstructions.MAND = function(face1, face2) { return matrixAnd(face1, face2); };  // <--- NEW
CuboidInstructions.MOR = function(face1, face2) { return matrixOr(face1, face2); };  // <--- NEW
CuboidInstructions.MXOR = function(face1, face2) { return matrixXor(face1, face2); };  // <--- NEW
CuboidInstructions.MNOT = function(face) { return matrixNot(face); };  // <--- NEW
CuboidInstructions.MCON = function(face1, face2) { return matrixConsensus(face1, face2); };  // <--- NEW
CuboidInstructions.MTRN = function(face) { return matrixTranspose(face); };  // <--- NEW
CuboidInstructions.FMIN = function(face) { return faceMin(face); };  // <--- NEW
CuboidInstructions.FCNT = function(face, value) { return faceCount(face, value); };  // <--- NEW
CuboidInstructions.CAND = function(cuboid1, cuboid2) { return cuboidCombine(cuboid1, cuboid2, tritAnd); };  // <--- NEW
CuboidInstructions.COR = function(cuboid1, cuboid2) { return cuboidCombine(cuboid1, cuboid2, tritOr); };  // <--- NEW
CuboidInstructions.CXOR = function(cuboid1, cuboid2) { return cuboidCombine(cuboid1, cuboid2, tritXor); };  // <--- NEW
CuboidInstructions.CSUB = function(cuboid1, cuboid2) { return cuboidCombine(cuboid1, cuboid2, tritSub); };  // <--- NEW
CuboidInstructions.CCON = function(cuboid1, cuboid2) { return cuboidCombine(cuboid1, cuboid2, tritConsensus); };  // <--- NEW
CuboidInstructions.CNOT = function(cuboid) { return cuboidNot(cuboid); };  // <--- NEW
CuboidInstructions.CCNT = function(cuboid, value) { return cuboidCount(cuboid, value); };  // <--- NEW
CuboidInstructions.SWAP = function(cuboid, size, axes) { return swapAxes(cuboid, size, axes); };  // <--- NEW

// Forth-like stack words on the cuboid stack (entries are { cuboid, controlBlock })  // <--- NEW
CuboidStack.prototype.top = function() {  // <--- NEW
  return this.stack.length > 0 ? this.stack[this.stack.length - 1] : null;  // <--- NEW
};  // <--- NEW

CuboidStack.prototype.dup = function() {  // <--- NEW
  var entry = this.top();  // <--- NEW
  if (entry !== null) this.push(entry.cuboid, entry.controlBlock);  // <--- NEW
  return this;  // <--- NEW
};  // <--- NEW

CuboidStack.prototype.drop = function() {  // <--- NEW
  this.stack.pop();  // <--- NEW
  return this;  // <--- NEW
};  // <--- NEW

CuboidStack.prototype.swap = function() {  // <--- NEW
  var n = this.stack.length;  // <--- NEW
  if (n >= 2) {  // <--- NEW
    var entry = this.stack[n - 1];  // <--- NEW
    this.stack[n - 1] = this.stack[n - 2];  // <--- NEW
    this.stack[n - 2] = entry;  // <--- NEW
  }  // <--- NEW
  return this;  // <--- NEW
};  // <--- NEW

CuboidStack.prototype.over = function() {  // <--- NEW
  var n = this.stack.length;  // <--- NEW
  if (n >= 2) this.push(this.stack[n - 2].cuboid, this.stack[n - 2].controlBlock);  // <--- NEW
  return this;  // <--- NEW
};  // <--- NEW

// Combine the top two entries with a cuboid instruction (CAND, COR, CXOR, CSUB, CCON); one entry is left  // <--- NEW
CuboidStack.prototype.apply = function(instruction) {  // <--- NEW
  var n = this.stack.length;  // <--- NEW
  if (n >= 2) {  // <--- NEW
    var second = this.stack.pop();  // <--- NEW
    var first = this.stack.pop();  // <--- NEW
    this.stack.push({ cuboid: CuboidInstructions[instruction](first.cuboid, second.cuboid), controlBlock: first.controlBlock });  // <--- NEW
  }  // <--- NEW
  return this;  // <--- NEW
};  // <--- NEW


// Test the system
function runCuboidCPUTest() {
  var size = 6; // 6x6x6 cuboid
  var cuboid = createTernaryCuboid(size);
  var controlBlock = createControlBlock(size);
  
  console.log("Testing Cuboid CPU Instruction Set");
  console.log("Cuboid size:", size + "x" + size + "x" + size, "=", size*size*size, "ternary elements");
  
  // Test matrix operations
  var faces = getFaces(cuboid, controlBlock);
  var addResult = CuboidInstructions.MADD(faces[0], faces[1]);
  var sumResult = CuboidInstructions.FSUM(faces[0]);
  
  console.log("Face 0 sum:", sumResult);
  console.log("Matrix add result (first row):", addResult[0]);
  
  // Test rotations
  var rotated = CuboidInstructions.ROTZ(cuboid, size, 90);
  console.log("Rotation completed");
  
  // Test AI decision tree evaluation
  var initialState = { cuboid: cuboid, controlBlock: controlBlock };
  var aiResult = evaluateDecisionTree(initialState, 3);
  
  console.log("AI Decision Tree Results:");
  console.log("Best outcome score:", aiResult.bestOutcome);
  console.log("Best path:", aiResult.bestPath);
  console.log("Search depth:", aiResult.searchDepth);
}

// Run the test
runCuboidCPUTest();