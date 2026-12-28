'use strict';
const { installDomquake } = require('./quakes.browser.js');

/** The list of quakes, readable in Node. Building the list touches no browser objects. */
const quakeList = () => installDomquake().list();

module.exports = { quakeList };
