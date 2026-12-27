// Run by GitHub every half hour: take one reading of the Roblox charts and add it to the history.
process.env.CROSSDROP_GAP='20';delete process.env.CROSSDROP_ONLINE;
require('./lib').refresh().then(d=>console.log('Recorded',d.games.length,'games'),e=>{console.error(e.message);process.exit(1)});
