// Données de démonstration FICTIVES (utilisées quand aucune clé API n'est configurée)
(function () {
  let seed = 42;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  const int = (a, b) => Math.floor(a + rnd() * (b - a + 1));

  const NAMES = ["SHELLY","COLT","BULL","BROCK","RICO","SPIKE","BARLEY","JESSIE","NITA","DYNAMIKE","EL PRIMO","MORTIS","CROW","POCO","BO","PIPER","PAM","TARA","DARRYL","PENNY","FRANK","GENE","TICK","LEON","ROSA","CARL","BIBI","8-BIT","SANDY","BEA","EMZ","MR. P","MAX","JACKY","GALE","NANI","SPROUT","SURGE","COLETTE","AMBER","LOU","BYRON","EDGAR","RUFFS","STU","BELLE","SQUEAK","GROM","BUZZ","GRIFF","ASH","MEG","LOLA","FANG","EVE","JANET","BONNIE","OTIS","SAM","GUS","BUSTER","CHESTER","GRAY","MANDY","R-T","WILLOW","MAISIE","HANK","CORDELIUS","DOUG","PEARL","CHUCK","CHARLIE","MICO","KIT"];
  const ids = [16000000,16000001,16000002,16000003,16000004,16000005,16000006,16000007,16000008,16000009,16000010,16000011,16000012,16000013,16000014,16000015,16000016,16000017,16000018,16000019,16000020,16000021,16000022,16000023,16000024,16000025,16000026,16000027,16000028,16000029,16000030,16000031,16000032,16000034,16000035,16000036,16000037,16000038,16000039,16000040,16000041,16000042,16000043,16000044,16000045,16000046,16000047,16000048,16000049,16000050,16000051,16000052,16000053,16000054,16000056,16000057,16000058,16000059,16000060,16000061,16000062,16000063,16000064,16000065,16000066,16000067,16000068,16000069,16000070,16000071,16000072,16000073,16000074,16000075,16000076];
  const brawlers = NAMES.map((name, i) => ({ id: ids[i], name }));

  const PSEUDOS = ["Nova","Zyx","KaiZen","Lumi","Ryo","Toxik","Vortex","Mira","Dex","Pyro","Aiko","Blitz","Sora","Kenzo","Yuna","Rex","Kami","Neo","Zed","Luna","Akira","Vex","Iris","Onyx","Haze"];
  const SUFFIX = ["", "_BS", "★", "YT", "TTV", "77", "x", "Pro", "FR"];
  const CLUBS = ["Les Brawlers", "Team Nova", "Élite FR", "Night Owls", "Galaxy", "Tribe Gaming", "Shadow Club", "Royal Squad", "Phoenix", "Crimson"];
  const tag = () => "#" + Array.from({ length: 8 }, () => pick("0289PYLQGRJCUV".split(""))).join("");
  const name = () => pick(PSEUDOS) + pick(SUFFIX);

  const MODES = [
    { mode: "gemGrab", maps: ["Mine Hard-Rock", "Fort de gemmes", "Double Swoosh"] },
    { mode: "brawlBall", maps: ["Super Plage", "Pinball Dreams", "Center Stage"] },
    { mode: "heist", maps: ["Coffre-fort sécurisé", "Pont trop loin", "Hot Potato"] },
    { mode: "bounty", maps: ["Cachette", "Shooting Star", "Layer Cake"] },
    { mode: "knockout", maps: ["Belle's Rock", "Goldarm Gulch", "Out in the Open"] },
    { mode: "hotZone", maps: ["Ring of Fire", "Dueling Beetles", "Open Business"] },
    { mode: "soloShowdown", maps: ["Skull Creek", "Cavern Churn", "Feast or Famine"] },
  ];

  function makePlayer(t) {
    const owned = brawlers.slice().sort(() => rnd() - 0.5).slice(0, int(55, 75));
    const pb = owned.map((b) => {
      const trophies = int(300, 1200);
      return { id: b.id, name: b.name, power: int(7, 11), rank: Math.min(50, Math.floor(trophies / 25) + 1), trophies, highestTrophies: trophies + int(0, 150) };
    });
    const trophies = pb.reduce((s, b) => s + b.trophies, 0);
    return {
      tag: t, name: t === "#2Y2L0UC0LL" ? "KD6" : "Brawler" + t.slice(1, 4), nameColor: t === "#2Y2L0UC0LL" ? "0xff4ddbff" : "0xffffc928",
      icon: { id: 28000000 + int(0, 40) },
      trophies, highestTrophies: trophies + int(200, 3000), expLevel: int(150, 320),
      "3vs3Victories": int(5000, 25000), soloVictories: int(500, 4000), duoVictories: int(300, 3000),
      club: { tag: tag(), name: pick(CLUBS) },
      brawlers: pb,
    };
  }

  function makeBattlelog(t) {
    const items = [];
    for (let i = 0; i < 25; i++) {
      const ev = pick(MODES);
      const time = new Date(Date.now() - i * int(10, 60) * 60000).toISOString().replace(/[-:]/g, "").replace(/\.\d+Z/, ".000Z");
      if (ev.mode === "soloShowdown") {
        const rank = int(1, 10);
        items.push({ battleTime: time, event: { mode: ev.mode, map: pick(ev.maps) },
          battle: { mode: ev.mode, type: "ranked", rank, trophyChange: [8, 7, 6, 5, 4, 2, 0, -1, -2, -3][rank - 1],
            players: [{ tag: t, name: "Moi", brawler: pick(brawlers) }] } });
      } else {
        const res = rnd() < 0.58 ? "victory" : rnd() < 0.9 ? "defeat" : "draw";
        const team = (me) => Array.from({ length: 3 }, (_, k) => ({ tag: me && k === 0 ? t : tag(), name: name(), brawler: pick(brawlers) }));
        items.push({ battleTime: time, event: { mode: ev.mode, map: pick(ev.maps) },
          battle: { mode: ev.mode, type: "ranked", result: res, duration: int(60, 180),
            trophyChange: res === "victory" ? 8 : res === "defeat" ? -6 : 0, teams: [team(true), team(false)] } });
      }
    }
    return { items };
  }

  function makeRankingPlayers() {
    let t = 95000 + int(0, 5000);
    return { items: Array.from({ length: 200 }, (_, i) => {
      t -= int(20, 300);
      return { tag: tag(), name: name(), trophies: t, rank: i + 1, icon: { id: 28000000 + int(0, 40) }, club: { name: pick(CLUBS) } };
    }) };
  }
  function makeRankingClubs() {
    let t = 3000000;
    return { items: Array.from({ length: 200 }, (_, i) => {
      t -= int(500, 6000);
      return { tag: tag(), name: pick(CLUBS) + " " + int(1, 99), trophies: t, rank: i + 1, memberCount: int(25, 30), badgeId: 8000000 + int(0, 60) };
    }) };
  }
  function makeRankingBrawler() {
    let t = 2000;
    return { items: Array.from({ length: 200 }, (_, i) => {
      t -= int(0, 4);
      return { tag: tag(), name: name(), trophies: t, rank: i + 1, icon: { id: 28000000 + int(0, 40) }, club: { name: pick(CLUBS) } };
    }) };
  }

  function makeMeta() {
    const strength = Object.fromEntries(brawlers.map((b) => [b.name, rnd()]));
    const modes = {};
    const total = {};
    for (const m of MODES) {
      modes[m.mode] = brawlers.map((b) => {
        const picks = Math.floor(20 + strength[b.name] * 400 * rnd());
        const winRate = 0.42 + strength[b.name] * 0.14 + (rnd() - 0.5) * 0.06;
        const wins = Math.round(picks * winRate);
        (total[b.name] ||= { picks: 0, wins: 0 });
        total[b.name].picks += picks; total[b.name].wins += wins;
        return { name: b.name, picks, wins, winRate: wins / picks };
      }).sort((a, b) => b.picks - a.picks);
    }
    return {
      sampledPlayers: 100, battles: 2400, updatedAt: new Date().toISOString(), modes,
      brawlers: Object.entries(total).map(([name, s]) => ({ name, ...s, winRate: s.wins / s.picks })).sort((a, b) => b.picks - a.picks),
    };
  }

  function makeEvents() {
    return MODES.map((m, i) => ({
      startTime: new Date(Date.now() - 3600e3).toISOString(),
      endTime: new Date(Date.now() + (i + 2) * 3600e3).toISOString(),
      event: { id: 15000000 + i, mode: m.mode, map: pick(m.maps) },
    }));
  }

  const meta = makeMeta();
  window.DEMO = {
    get(path) {
      let m;
      if ((m = path.match(/^\/api\/player\/([^/]+)\/(battlelog|battles)$/))) return makeBattlelog("#" + m[1]);
      if (/\/history$/.test(path)) return { trackingSince: Date.now(), snapshots: [], names: [], storedBattles: 25, tracked: false };
      if ((m = path.match(/^\/api\/player\/([^/]+)$/))) return makePlayer("#" + m[1].toUpperCase());
      if (/\/rankings\/\w+\/players$/.test(path)) return makeRankingPlayers();
      if (/\/rankings\/\w+\/clubs$/.test(path)) return makeRankingClubs();
      if (/\/rankings\/\w+\/brawlers\/\d+$/.test(path)) return makeRankingBrawler();
      if (path === "/api/brawlers") return { items: brawlers };
      if (path === "/api/events") return makeEvents();
      if (path === "/api/meta") return meta;
      throw new Error("Introuvable");
    },
  };
})();
