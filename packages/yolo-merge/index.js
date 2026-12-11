#!/usr/bin/env node
// yolo-merge: runs `decision-model-leaderboard yolo` with the same arguments.
process.argv.splice(2, 0, 'yolo');
require('decision-model-leaderboard/bin/cli.js');
