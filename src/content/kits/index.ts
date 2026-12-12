/**
 * Every kit in the game. A kit is a JSON file in this folder; add the file
 * and one line here. Ids must be unique.
 */
import brakvikHome from "./brakvik-home.json";
import fjordbla from "./fjordbla.json";
import granskog from "./granskog.json";
import havdyp from "./havdyp.json";
import kobber from "./kobber.json";
import midnattsol from "./midnattsol.json";
import morketidAway from "./morketid-away.json";
import nordlys from "./nordlys.json";
import polarnatt from "./polarnatt.json";
import retroRed from "./retro-red.json";
import rosenrod from "./rosenrod.json";
import skifer from "./skifer.json";
import vinterhvit from "./vinterhvit.json";

export type Kit = typeof brakvikHome;

export const ALL_KITS: Kit[] = [brakvikHome, fjordbla, granskog, havdyp, kobber, midnattsol, morketidAway, nordlys, polarnatt, retroRed, rosenrod, skifer, vinterhvit];
