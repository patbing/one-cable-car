import test from "node:test";
import assert from "node:assert/strict";

import {
    SLOTS,
    RESIDENTS,
    RESIDENT_IDS,
    RESIDENT_BY_ID,
    LOCATIONS,
    LOCATION_BY_ID,
    PUBLIC_LOCATIONS,
    TOTAL_WISHES,
    MAX_EMPTY_SLOTS,
    EXAMPLE_RULES,
} from "../js/town.js";
import {
    OBEYS_VALUES,
    METRIC_KEYS,
    METRIC_DEFS,
    PHYSICAL_NOTICE,
    EVENT_LIMIT,
    QUIET_DAY_EVENT,
    rotatedResidents,
    normalizePlan,
    validateModelReply,
    normalizeReply,
    stripOuterQuotes,
    orderResidentsByObeys,
    metWithMap,
    scoreEvent,
    rankEvents,
    planMapFromResidents,
    simulate,
    createBaseline,
    buildEvents,
    compareMetrics,
    chooseBiggestSurprise,
    formatTimelineText,
    physicalLimitNotice,
    buildResidentFacts,
    buildSystemPrompt,
    buildPromptMessages,
} from "../js/engine.js";
import { DEMO_DAYS, DEMO_NOTE } from "../js/demo.js";

const clone = (value) => JSON.parse(JSON.stringify(value));
const words = (text) => String(text).trim().split(/\s+/).filter(Boolean).length;

function demoHistory() {
    const baseline = createBaseline();
    let previousSim = baseline.sim;
    const days = DEMO_DAYS.map((item) => {
        const normalized = normalizeReply({ reading: item.reading, residents: item.residents });
        const sim = simulate(planMapFromResidents(normalized.residents), item.day);
        const record = {
            day: item.day,
            rule: item.rule,
            isBaseline: false,
            reading: normalized.reading,
            residents: normalized.residents,
            sim,
            metrics: sim.metrics,
            events: buildEvents(sim, previousSim),
        };
        previousSim = sim;
        return record;
    });
    return [baseline, ...days];
}

function allHomePlans() {
    return Object.fromEntries(RESIDENTS.map((resident) => [resident.id, Array(SLOTS.length).fill(resident.home)]));
}

function assertCapacityInvariant(sim) {
    for (const slot of sim.slots) {
        let total = 0;
        for (const place of LOCATIONS) {
            const count = slot.occupancy[place.id];
            assert.equal(count, slot.byLocation[place.id].length);
            assert.ok(count >= 0, `${place.id} has negative occupancy`);
            assert.ok(count <= place.capacity, `${place.id} is over capacity at ${slot.time}`);
            total += count;
        }
        assert.equal(total, RESIDENTS.length, `every resident must be somewhere at ${slot.time}`);
        assert.deepEqual(Object.keys(slot.at).sort(), [...RESIDENT_IDS].sort());
    }
}

const FIVE_UP_PLANS = {
    oddny: ["home-oddny", "herb-garden", "herb-garden", "herb-garden", "herb-garden", "home-oddny"],
    basile: ["home-basile", "school", "school", "observatory", "bakery", "home-basile"],
    lovis: ["home-lovis", "herb-garden", "herb-garden", "herb-garden", "herb-garden", "home-lovis"],
    mirela: ["home-mirela", "school", "school", "observatory", "clinic", "home-mirela"],
    tovald: ["home-tovald", "herb-garden", "herb-garden", "herb-garden", "herb-garden", "home-tovald"],
    sunniva: ["home-sunniva", "school", "school", "observatory", "school", "home-sunniva"],
    quirin: ["home-quirin", "school", "school", "observatory", "school", "home-quirin"],
    perpetua: ["home-perpetua", "school", "school", "observatory", "bakery", "home-perpetua"],
};

test("town data: eight distinct residents, six hours and fixed capacities", () => {
    assert.deepEqual(SLOTS.map((slot) => slot.time), ["7:00", "9:00", "11:00", "13:00", "16:00", "19:00"]);
    assert.equal(RESIDENTS.length, 8);
    assert.equal(new Set(RESIDENT_IDS).size, 8);
    assert.equal(new Set(RESIDENTS.map((r) => r.name)).size, 8);
    assert.equal(new Set(RESIDENTS.map((r) => r.initial)).size, 8);
    assert.equal(new Set(RESIDENTS.map((r) => r.color)).size, 8);
    assert.deepEqual(OBEYS_VALUES, ["yes", "no", "technically"]);

    assert.equal(RESIDENTS.filter((r) => r.village === "upper").length, 4);
    assert.equal(RESIDENTS.filter((r) => r.village === "lower").length, 4);
    assert.equal(LOCATIONS.filter((p) => p.kind === "home").length, 8);

    const capacities = Object.fromEntries(PUBLIC_LOCATIONS.map((p) => [p.id, p.capacity]));
    assert.deepEqual(capacities, {
        observatory: 4,
        "herb-garden": 4,
        bakery: 3,
        school: 6,
        clinic: 2,
    });
    for (const home of LOCATIONS.filter((p) => p.kind === "home")) {
        assert.equal(home.capacity, 3, "a house fits its owner and two guests");
    }

    for (const resident of RESIDENTS) {
        const home = LOCATION_BY_ID[resident.home];
        assert.ok(home, `${resident.id} home exists`);
        assert.equal(home.kind, "home");
        assert.equal(home.owner, resident.id);
        assert.equal(home.village, resident.village);
        assert.ok(LOCATION_BY_ID[resident.work]);
        assert.ok(resident.pronoun === "he" || resident.pronoun === "she", `${resident.name} pronoun`);
        assert.equal(resident.wishes.length, 2);
        for (const wish of resident.wishes) {
            assert.ok(wish.text.length > 0);
            assert.ok(wish.short.length > 0, `${resident.id} ${wish.id} short phrase`);
            assert.equal(LOCATION_BY_ID[wish.placeId]?.kind, "public");
        }
        assert.equal(resident.usualDay.length, 6);
        assert.equal(resident.usualDay[0], resident.home);
        assert.equal(resident.usualDay[5], resident.home);
        for (const placeId of resident.usualDay) assert.ok(LOCATION_BY_ID[placeId], `${placeId} is a place`);
    }
    assert.equal(TOTAL_WISHES, 16);
    assert.equal(MAX_EMPTY_SLOTS, 30);
    assert.equal(EXAMPLE_RULES.length, 6);
    assert.ok(EXAMPLE_RULES.every((rule) => physicalLimitNotice(rule) === null));
});

test("resident colours stay readable with cream lettering (contrast at least 4.5:1)", () => {
    const luminance = (hex) => {
        const channels = [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16) / 255);
        const linear = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
        return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
    };
    const contrast = (a, b) => {
        const first = luminance(a);
        const second = luminance(b);
        return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
    };
    for (const resident of RESIDENTS) {
        assert.ok(contrast(resident.color, "#fff8ea") >= 4.5, `${resident.name}'s token contrast`);
    }
    assert.ok(contrast("#b3261e", "#fff8ea") >= 4.5, "red car with cream text");
    assert.ok(contrast("#13263d", "#f3e9d2") >= 4.5, "navy ink on cream paper");
});

test("normalizePlan repairs short, unknown and missing plans; 7:00 is always home", () => {
    const oddny = RESIDENT_BY_ID.oddny;
    assert.deepEqual(normalizePlan(undefined, oddny), oddny.usualDay);
    assert.notEqual(normalizePlan(undefined, oddny), oddny.usualDay);

    const repaired = normalizePlan(["herb-garden", "bakery", "nowhere"], oddny);
    assert.deepEqual(repaired, [
        "home-oddny",
        "bakery",
        "home-oddny",
        "home-oddny",
        "home-oddny",
        "home-oddny",
    ]);

    const long = normalizePlan(
        ["observatory", "observatory", "observatory", "observatory", "observatory", "observatory", "school"],
        oddny,
    );
    assert.equal(long.length, 6);
    assert.deepEqual(long, [
        "home-oddny",
        "observatory",
        "observatory",
        "observatory",
        "observatory",
        "observatory",
    ]);
    assert.deepEqual(normalizePlan("not a plan", oddny), oddny.usualDay);
});

test("normalizeReply accepts long words, repairs broken plans and fills missing or duplicate residents", () => {
    const longSays = Array.from({ length: 34 }, (_, index) => `word${index + 1}`).join(" ");
    const longReading =
        "This reading is allowed to run a little past the twenty word target because the engine accepts small overruns without throwing the whole day away.";
    const raw = {
        reading: longReading,
        residents: [
            { id: "oddny", plan: ["home-oddny"], obeys: "YES", says: longSays },
            { id: "basile", plan: ["home-basile", "nowhere", "bakery"], obeys: "maybe", says: 123 },
            { id: "lovis", plan: "not a list", obeys: "technically", says: "  Lovis speaks.  " },
            {
                id: "mirela",
                plan: ["home-mirela", "bakery", "bakery", "bakery", "bakery", "home-mirela"],
                obeys: "yes",
                says: "First Mirela.",
            },
            {
                id: "mirela",
                plan: ["home-mirela", "school", "school", "school", "school", "home-mirela"],
                obeys: "no",
                says: "Second Mirela.",
            },
            {
                id: "tovald",
                plan: ["observatory", "observatory", "observatory", "observatory", "observatory", "observatory"],
                obeys: "no",
                says: "No home at seven.",
            },
            { id: "nobody", plan: ["home-nobody"], obeys: "yes", says: "Ignored." },
            {
                id: "sunniva",
                plan: ["home-sunniva", "school", "school", "school", "school", "home-sunniva"],
                obeys: "yes",
                says: "Sunniva speaks.",
            },
            {
                id: "quirin",
                plan: ["home-quirin", "school", "school", "school", "school"],
                obeys: null,
                says: "Quirin speaks.",
            },
        ],
    };

    const normalized = normalizeReply(raw);
    assert.equal(normalized.reading, longReading);
    assert.ok(words(normalized.reading) > 20, "a long reading is kept, not rejected");
    assert.equal(normalized.residents.length, 8);
    assert.deepEqual(normalized.residents.map((r) => r.id), RESIDENT_IDS);

    const byId = Object.fromEntries(normalized.residents.map((r) => [r.id, r]));
    assert.equal(words(byId.oddny.says), 34, "a long speech is kept, not rejected");
    assert.equal(byId.oddny.says, longSays);
    assert.equal(byId.oddny.obeys, "yes");
    assert.deepEqual(byId.oddny.plan, [
        "home-oddny",
        "home-oddny",
        "home-oddny",
        "home-oddny",
        "home-oddny",
        "home-oddny",
    ]);

    assert.deepEqual(byId.basile.plan, [
        "home-basile",
        "home-basile",
        "bakery",
        "home-basile",
        "home-basile",
        "home-basile",
    ]);
    assert.equal(byId.basile.obeys, "no");
    assert.equal(byId.basile.says, "");

    assert.deepEqual(byId.lovis.plan, RESIDENT_BY_ID.lovis.usualDay);
    assert.equal(byId.lovis.obeys, "technically");
    assert.equal(byId.lovis.says, "Lovis speaks.");

    assert.equal(byId.mirela.says, "First Mirela.");
    assert.equal(byId.mirela.obeys, "yes");
    assert.equal(byId.mirela.plan[1], "bakery");

    assert.deepEqual(byId.tovald.plan, [
        "home-tovald",
        "observatory",
        "observatory",
        "observatory",
        "observatory",
        "observatory",
    ]);
    assert.equal(byId.quirin.plan.length, 6);
    assert.deepEqual(byId.quirin.plan, [
        "home-quirin",
        "school",
        "school",
        "school",
        "school",
        "home-quirin",
    ]);
    assert.equal(byId.quirin.obeys, "no");

    assert.deepEqual(byId.perpetua.plan, RESIDENT_BY_ID.perpetua.usualDay);
    assert.equal(byId.perpetua.obeys, null);
    assert.equal(byId.perpetua.says, "");

    assert.ok(normalized.repairs.length >= 6);
    assert.ok(normalized.repairs.some((line) => line.includes("duplicate")));
    assert.ok(normalized.repairs.some((line) => line.includes("Perpetua was missing")));
    assert.ok(normalized.repairs.some((line) => line.includes("not a list")));
    assert.ok(normalized.repairs.some((line) => line.includes("unknown id")));
});

test("stripOuterQuotes removes one or more layers of quotes; resident cards put no and technically first", () => {
    assert.equal(stripOuterQuotes('"The rule says no bread."'), "The rule says no bread.");
    assert.equal(stripOuterQuotes("“The rule says no bread.”"), "The rule says no bread.");
    assert.equal(stripOuterQuotes('""Double wrapped.""'), "Double wrapped.");
    assert.equal(stripOuterQuotes("  'Single wrapped'  "), "Single wrapped");
    assert.equal(stripOuterQuotes("She said 'technically' and left."), "She said 'technically' and left.");
    assert.equal(stripOuterQuotes(""), "");

    const normalized = normalizeReply({
        reading: '“Nobody may carry bread uphill.”',
        residents: [
            { id: "oddny", plan: ["home-oddny"], obeys: "yes", says: '"The rule says nobody. I checked."' },
            { id: "basile", plan: ["home-basile"], obeys: "technically", says: "“A roll is not bread uphill.”" },
            { id: "lovis", plan: ["home-lovis"], obeys: "yes", says: "Tea fixes most things." },
        ],
    });
    assert.equal(normalized.reading, "Nobody may carry bread uphill.");
    const byId = Object.fromEntries(normalized.residents.map((entry) => [entry.id, entry]));
    assert.equal(byId.oddny.says, "The rule says nobody. I checked.");
    assert.equal(byId.basile.says, "A roll is not bread uphill.");
    assert.equal(byId.lovis.says, "Tea fixes most things.");

    const ordered = orderResidentsByObeys([
        { id: "oddny", obeys: "yes" },
        { id: "basile", obeys: "no" },
        { id: "lovis", obeys: "yes" },
        { id: "mirela", obeys: "technically" },
        { id: "tovald", obeys: "technically" },
        { id: "sunniva", obeys: "no" },
        { id: "quirin", obeys: "yes" },
        { id: "perpetua", obeys: "yes" },
    ]);
    assert.deepEqual(ordered.map((r) => r.id), [
        "basile",
        "sunniva",
        "mirela",
        "tovald",
        "oddny",
        "lovis",
        "quirin",
        "perpetua",
    ]);
    assert.deepEqual(
        orderResidentsByObeys(createBaseline().residents).map((r) => r.id),
        RESIDENT_IDS,
        "the baseline has no obeys marks, so town order stays",
    );
});

test("scoreEvent and rankEvents are pure, prefer changes and fall back to one quiet line", () => {
    assert.equal(scoreEvent({ magnitude: 4, changed: false }), 4);
    assert.ok(scoreEvent({ magnitude: 4, changed: true }) > scoreEvent({ magnitude: 4, changed: false }));
    assert.equal(scoreEvent({ magnitude: 0, changed: true }), 0);
    assert.equal(scoreEvent({ magnitude: -3, changed: true }), 0);
    assert.equal(scoreEvent({}), 0);
    assert.equal(scoreEvent(null), 0);

    const candidates = [
        { kind: "crowd", magnitude: 4, changed: false, text: "Steady crowd." },
        { kind: "turn", magnitude: 5, changed: true, text: "New turn-away." },
        { kind: "empty", magnitude: 3, changed: true, text: "Newly empty place." },
        { kind: "wish", magnitude: 7, changed: false, text: "Steady miss." },
    ];
    const snapshot = JSON.parse(JSON.stringify(candidates));
    const top = rankEvents(candidates, 3);
    assert.deepEqual(candidates, snapshot, "rankEvents must not mutate its input");
    assert.equal(top.length, 3);
    assert.equal(top[0].text, "New turn-away.");
    assert.equal(top[1].text, "Newly empty place.");
    assert.equal(top[2].text, "Steady miss.");
    assert.deepEqual(rankEvents(candidates, 1).map((item) => item.text), ["New turn-away."]);
    assert.deepEqual(rankEvents([]).map((item) => item.text), [QUIET_DAY_EVENT]);
    assert.equal(QUIET_DAY_EVENT, "A quiet day. The rule changed less than you might think.");
    assert.equal(rankEvents([{ magnitude: 0, text: "Nothing." }])[0].text, QUIET_DAY_EVENT);

    const quietSim = {
        slots: PUBLIC_LOCATIONS.map((place) => ({
            at: {},
            occupancy: { [place.id]: 1 },
        })),
        transitions: [],
        wishesByResident: Object.fromEntries(
            RESIDENTS.map((resident) => [resident.id, { met: [...resident.wishes], missed: [] }]),
        ),
        lonelyIds: [],
        maxCrowdDetail: { count: 1, locationId: "school", time: "9:00" },
    };
    assert.deepEqual(buildEvents(quietSim), [QUIET_DAY_EVENT]);
});

test("events are people-centred, at most three, and changes from yesterday come first", () => {
    const baseline = createBaseline();
    assert.equal(EVENT_LIMIT, 3);

    // All-home day after the ordinary day: wishes met yesterday and missed
    // today are changes, so they lead.
    const allHome = simulate(allHomePlans(), 0);
    const emptyAfter = buildEvents(allHome, baseline.sim);
    assert.equal(emptyAfter.length, 3);
    assert.ok(emptyAfter.includes("Oddny had her herb tea yesterday. Today she did not."));
    assert.ok(emptyAfter.every((line) => !/wanted the .* car/.test(line)));

    // A place that had a visitor yesterday and none today is a change too.
    const clinicYesterday = allHomePlans();
    clinicYesterday.quirin = ["home-quirin", "clinic", "home-quirin", "home-quirin", "home-quirin", "home-quirin"];
    const clinicEvents = buildEvents(allHome, simulate(clinicYesterday, 0));
    assert.equal(clinicEvents[0], "Nobody set foot in the Clinic all day.");

    // Basile met his roll wish yesterday (the ordinary day) but not today.
    const noRollPlans = Object.fromEntries(
        RESIDENTS.map((resident) => [resident.id, [...resident.usualDay]]),
    );
    noRollPlans.basile = Array(SLOTS.length).fill("home-basile");
    const noRoll = simulate(noRollPlans, 0);
    const lostEvents = buildEvents(noRoll, baseline.sim);
    assert.ok(lostEvents.includes("Basile had his roll yesterday. Today he did not."), lostEvents.join(" | "));
    assert.equal(lostEvents.length, 3);

    // A crowd that grew from yesterday is kept; the largest crowd is a
    // plain counted line when nothing else about it changed.
    const baselineEvents = baseline.events;
    assert.ok(baselineEvents.includes("3 people crowded into Herb Garden at 13:00."));
    assert.ok(baselineEvents.some((line) => line === "Lovis met nobody all day."));

    // Meeting different people is measured from shared places.
    const met = metWithMap(baseline.sim);
    assert.equal(Object.keys(met).length, 8);
    assert.ok(met.lovis.length >= 0 && Array.isArray(met.lovis));

    for (const line of [...baselineEvents, ...emptyAfter, ...lostEvents]) {
        assert.ok(!line.includes("Nobody was turned away"));
        assert.ok(!line.includes("Every resident met"));
        assert.ok(!/wanted the .* car .* fit/i.test(line));
    }
});

test("validateModelReply accepts recoverable defects and rejects unusable shapes", () => {
    const validResidents = RESIDENTS.map((resident) => ({
        id: resident.id,
        plan: [...resident.usualDay],
        obeys: "yes",
        says: "A line.",
    }));

    assert.equal(validateModelReply({ reading: "A clear reading.", residents: validResidents }).ok, true);
    assert.equal(
        validateModelReply({
            reading: "A very long reading ".repeat(12).trim(),
            residents: validResidents.map((entry) => ({ ...entry, says: "word ".repeat(40).trim() })),
        }).ok,
        true,
        "slightly or greatly over-long words are not a format failure",
    );
    assert.equal(
        validateModelReply({
            reading: "Only one resident came back, with a short plan.",
            residents: [{ id: "oddny", plan: ["home-oddny"] }],
        }).ok,
        true,
        "missing residents and short or unknown plans are repaired by normalizeReply",
    );
    assert.equal(
        validateModelReply({
            reading: "One usable entry and junk entries.",
            residents: [
                { id: "ghost", plan: [] },
                null,
                { id: "basile", plan: ["home-basile", "nowhere", "bakery"] },
            ],
        }).ok,
        true,
    );

    const badShapes = [
        null,
        "just words",
        [],
        {},
        { reading: "x" },
        { reading: "   ", residents: validResidents },
        { residents: validResidents },
        { reading: "x", residents: [] },
        { reading: "x", residents: "not a list" },
        { reading: "x", residents: [{ id: "ghost", plan: ["nowhere"] }] },
        { reading: "x", residents: [{ id: "oddny" }] },
        { reading: "x", residents: [{ id: "ghost", plan: [] }, { id: "oddny", plan: "short" }] },
    ];
    for (const bad of badShapes) {
        const check = validateModelReply(bad);
        assert.equal(check.ok, false, `should reject ${JSON.stringify(bad)}`);
        assert.ok(check.errors.length > 0);
        assert.ok(check.errors.every((line) => typeof line === "string" && line.length > 0));
    }
});

test("simulate is deterministic, pure and rotates the resident order by day", () => {
    const planMap = Object.fromEntries(RESIDENTS.map((resident) => [resident.id, [...resident.usualDay]]));
    const snapshot = clone(planMap);
    const first = simulate(planMap, 2);
    const second = simulate(planMap, 2);
    assert.deepEqual(first, second);
    assert.deepEqual(planMap, snapshot, "simulate must not mutate the plans it is given");

    assert.equal(first.rotationOffset, 2);
    assert.deepEqual(first.orderedIds, rotatedResidents(2).map((person) => person.id));
    assert.deepEqual(first.orderedIds, [...RESIDENT_IDS.slice(2), ...RESIDENT_IDS.slice(0, 2)]);
    assert.notDeepEqual(first.orderedIds, RESIDENT_IDS);

    const dayEight = simulate(planMap, 8);
    assert.equal(dayEight.rotationOffset, 0);
    assert.deepEqual(dayEight.orderedIds, RESIDENT_IDS);
    assert.deepEqual(dayEight.transitions, simulate(planMap, 0).transitions);

    assert.deepEqual(simulate({}, 0).metrics, createBaseline().metrics);
    assert.equal(rotatedResidents(0).length, 8);
});

const CROWDED_GARDEN_PLANS = {
    oddny: ["home-oddny", "herb-garden", "herb-garden", "herb-garden", "herb-garden", "home-oddny"],
    basile: ["home-basile", "bakery", "school", "herb-garden", "school", "home-basile"],
    lovis: ["home-lovis", "herb-garden", "herb-garden", "herb-garden", "herb-garden", "home-lovis"],
    mirela: ["home-mirela", "clinic", "clinic", "herb-garden", "bakery", "home-mirela"],
    tovald: ["home-tovald", "observatory", "observatory", "observatory", "observatory", "home-tovald"],
    sunniva: ["home-sunniva", "school", "school", "herb-garden", "clinic", "home-sunniva"],
    quirin: ["home-quirin", "school", "school", "herb-garden", "school", "home-quirin"],
    perpetua: ["home-perpetua", "bakery", "bakery", "herb-garden", "bakery", "home-perpetua"],
};

test("five people want the 13:00 car up: four board, one misses, two turn away at the full place", () => {
    const sim = simulate(CROWDED_GARDEN_PLANS, 0);
    assertCapacityInvariant(sim);

    const transition = sim.transitions[2]; // 11:00 -> 13:00
    assert.equal(transition.fromTime, "11:00");
    assert.equal(transition.toTime, "13:00");
    assert.equal(transition.turnedAway.length, 2);
    assert.deepEqual(transition.upQueue.map((item) => item.id), ["basile", "mirela", "sunniva", "quirin", "perpetua"]);
    assert.deepEqual(transition.upQueue.map((item) => item.boarded), [true, true, true, true, false]);
    assert.deepEqual(transition.missedIds, ["perpetua"]);
    assert.deepEqual(transition.missedByDirection, { up: ["perpetua"], down: [] });
    assert.deepEqual(transition.turnedAway.map((item) => item.id), ["sunniva", "quirin"]);
    assert.ok(transition.turnedAway.every((item) => item.boarded === true));
    assert.ok(transition.turnedAway.every((item) => item.direction === "up" && item.dest === "herb-garden"));
    assert.equal(transition.upQueue[4].turnedAway, false);

    const atOne = sim.slots[3];
    assert.deepEqual(atOne.byLocation["herb-garden"], ["oddny", "basile", "lovis", "mirela"]);
    assert.equal(atOne.occupancy["herb-garden"], 4);
    assert.equal(atOne.at.perpetua, "bakery", "the person who could not board stays where she was");
    assert.equal(atOne.at.sunniva, "school", "the person turned away stays where she was");
    assert.equal(atOne.at.quirin, "school");

    assert.equal(sim.metrics.missedBoardings, 1);
    assert.equal(sim.metrics.turnedAway, 2);
    assert.equal(sim.metrics.maxCrowd, 4);

    const events = buildEvents(sim);
    assert.equal(events.length, 3);
    assert.equal(
        events[0],
        "Perpetua missed the 13:00 car up and could not sip herb tea in the Herb Garden.",
    );
    assert.ok(events.includes("Sunniva was turned away at Herb Garden at 13:00. Herb Garden was full."));
    assert.ok(events.includes("Quirin was turned away at Herb Garden at 13:00. Herb Garden was full."));
    assert.ok(events.every((line) => !line.includes("daily wishes came true")));
});

test("four crossers fit exactly; day rotation changes who is left behind and repeats every eight days", () => {
    // With Quirin staying at home, exactly four people cross up to the Observatory.
    const fourPlans = clone(FIVE_UP_PLANS);
    fourPlans.quirin = ["home-quirin", "home-quirin", "home-quirin", "home-quirin", "home-quirin", "home-quirin"];
    const four = simulate(fourPlans, 0);
    const fourQueue = four.transitions[2].upQueue;
    assert.equal(fourQueue.length, 4);
    assert.ok(fourQueue.every((item) => item.boarded));
    assert.equal(four.transitions[2].missedCount, 0);
    assert.equal(four.metrics.missedBoardings, 0);
    assert.equal(four.metrics.turnedAway, 0);
    assert.equal(four.slots[3].occupancy.observatory, 4);
    assert.deepEqual(four.slots[3].byLocation.observatory, ["basile", "mirela", "sunniva", "perpetua"]);
    assertCapacityInvariant(four);

    // With five crossers, the rotated order decides who gets the four seats.
    const day0 = simulate(FIVE_UP_PLANS, 0);
    assert.deepEqual(day0.transitions[2].missedIds, ["perpetua"]);

    const day2 = simulate(FIVE_UP_PLANS, 2);
    assert.equal(day2.rotationOffset, 2);
    assert.deepEqual(day2.transitions[2].upQueue.map((item) => item.id), [
        "mirela",
        "sunniva",
        "quirin",
        "perpetua",
        "basile",
    ]);
    assert.deepEqual(day2.transitions[2].missedIds, ["basile"]);
    assert.equal(day2.slots[3].at.basile, "school");
    assert.equal(day2.slots[3].occupancy.observatory, 4);
    assert.equal(day2.metrics.missedBoardings, 1);
    assertCapacityInvariant(day2);

    const day7 = simulate(FIVE_UP_PLANS, 7);
    assert.deepEqual(day7.transitions[2].missedIds, ["quirin"]);

    const day8 = simulate(FIVE_UP_PLANS, 8);
    assert.equal(day8.rotationOffset, 0);
    assert.deepEqual(day8.transitions[2].missedIds, ["perpetua"]);
    assert.deepEqual(day8.transitions[2].upQueue.map((item) => item.id), day0.transitions[2].upQueue.map((item) => item.id));
    assert.equal(day8.metrics.missedBoardings, day0.metrics.missedBoardings);
});

test("a full same-village place turns a walker away at the door", () => {
    const plans = {
        basile: ["home-basile", "clinic", "clinic", "clinic", "clinic", "home-basile"],
        mirela: ["home-mirela", "clinic", "clinic", "clinic", "clinic", "home-mirela"],
        perpetua: ["home-perpetua", "home-perpetua", "clinic", "home-perpetua", "home-perpetua", "home-perpetua"],
    };
    const sim = simulate(plans, 0);
    assertCapacityInvariant(sim);
    assert.deepEqual(sim.slots[1].byLocation.clinic, ["basile", "mirela"]);

    const transition = sim.transitions[1]; // 9:00 -> 11:00
    const turned = transition.turnedAway.find((item) => item.id === "perpetua");
    assert.ok(turned, "Perpetua is turned away at the Clinic");
    assert.equal(turned.direction, "walk");
    assert.equal(turned.boarded, false);
    assert.equal(turned.from, "home-perpetua");
    assert.equal(turned.dest, "clinic");
    assert.equal(sim.slots[2].at.perpetua, "home-perpetua");
    assert.equal(sim.slots[2].occupancy.clinic, 2);
    assert.ok(sim.metrics.turnedAway >= 1);
    assert.equal(sim.metrics.missedBoardings, 0);
});

test("a wish counts only when the resident actually gets in; a turned-away wish scores zero", () => {
    const plans = {
        basile: ["home-basile", "bakery", "bakery", "bakery", "bakery", "home-basile"],
        perpetua: ["home-perpetua", "bakery", "bakery", "bakery", "bakery", "home-perpetua"],
        tovald: ["home-tovald", "bakery", "bakery", "bakery", "bakery", "home-tovald"],
        mirela: ["home-mirela", "clinic", "clinic", "bakery", "clinic", "home-mirela"],
    };
    const sim = simulate(plans, 0);
    assertCapacityInvariant(sim);

    // Bakery is full with Basile, Tovald and Perpetua all day.
    assert.equal(sim.slots[3].occupancy.bakery, 3);
    const turned = sim.transitions[2].turnedAway.find((item) => item.id === "mirela");
    assert.ok(turned, "Mirela is turned away at the Bakery");
    assert.equal(turned.dest, "bakery");
    assert.equal(sim.slots[3].at.mirela, "clinic");

    // Mirela planned the Bakery at 13:00, but never entered it.
    assert.equal(sim.wishesByResident.mirela.metCount, 0);
    assert.deepEqual(sim.wishesByResident.mirela.missed.map((wish) => wish.id), ["bakery-coffee", "measure-children"]);

    // Tovald actually reached the Bakery, so his roll wish counts; his garden wish does not.
    assert.equal(sim.wishesByResident.tovald.metCount, 1);
    assert.deepEqual(sim.wishesByResident.tovald.met.map((wish) => wish.id), ["seeded-roll"]);
    assert.deepEqual(sim.wishesByResident.tovald.missed.map((wish) => wish.id), ["herb-nap"]);

    const expectedMet = RESIDENTS.reduce((sum, resident) => sum + sim.wishesByResident[resident.id].metCount, 0);
    assert.equal(sim.metrics.wishesMet, expectedMet);
    assert.ok(sim.metrics.wishesMet < TOTAL_WISHES);
});

test("baseline ordinary day: fixed hand-written counts, counted events and no model text", () => {
    const baseline = createBaseline();
    assert.equal(baseline.isBaseline, true);
    assert.equal(baseline.day, 0);
    assert.equal(baseline.rule, "");
    assert.equal(baseline.reading, "");
    assert.equal(baseline.residents.length, 8);
    assert.ok(baseline.residents.every((entry) => entry.says === "" && entry.obeys === null));
    assert.deepEqual(baseline.metrics, {
        missedBoardings: 0,
        turnedAway: 1,
        wishesMet: 9,
        emptySlots: 11,
        lonely: 1,
        maxCrowd: 3,
    });
    assert.deepEqual(baseline.events, [
        "Quirin was turned away at Bakery at 13:00. Bakery was full.",
        "3 people crowded into Herb Garden at 13:00.",
        "Lovis met nobody all day.",
    ]);
    assert.equal(baseline.sim.emptyDetails.length, baseline.metrics.emptySlots);
    assert.equal(baseline.sim.lonelyIds.length, baseline.metrics.lonely);
    assert.equal(baseline.sim.slots.length, 6);
    assert.equal(baseline.sim.transitions.length, 5);
    assertCapacityInvariant(baseline.sim);

    for (const resident of RESIDENTS) {
        const alone = baseline.sim.lonelyIds.includes(resident.id);
        assert.equal(baseline.sim.metSomeone[resident.id], !alone);
        const sharedSlots = baseline.sim.slots.filter((slot) => slot.occupancy[slot.at[resident.id]] > 1);
        if (alone) assert.equal(sharedSlots.length, 0, `${resident.name} met nobody`);
        else assert.ok(sharedSlots.length > 0, `${resident.name} met someone`);
    }
});

test("staying home all day: no queues, no wishes, 30 empty place slots and everyone alone", () => {
    const sim = simulate(allHomePlans(), 0);
    assertCapacityInvariant(sim);
    assert.deepEqual(sim.metrics, {
        missedBoardings: 0,
        turnedAway: 0,
        wishesMet: 0,
        emptySlots: 30,
        lonely: 8,
        maxCrowd: 1,
    });
    assert.ok(sim.transitions.every((transition) => transition.upQueue.length === 0 && transition.downQueue.length === 0));
    assert.equal(sim.lonelyIds.length, 8);
    assert.deepEqual(buildEvents(sim), [
        "Nobody set foot in the Observatory all day.",
        "Nobody set foot in the Herb Garden all day.",
        "Nobody set foot in the Bakery all day.",
    ]);
});

test("physicalLimitNotice speaks up only when a rule tries to change the timetable or car", () => {
    for (const rule of [
        "The cable car runs all night.",
        "The car runs all day.",
        "The car should run every hour.",
        "Let eight people ride at once.",
        "Add a second cable car.",
        "More rides, please.",
        "Double the seats.",
        "Remove the capacity limit.",
        "Raise the capacity to fifty.",
        "The cable car is free and runs till midnight.",
        "There is no limit on riders.",
        "We need a bigger cabin.",
        "Five people should fit in the car.",
        "Let everyone ride at once.",
        "All eight should fit in one car.",
        "The car never stops.",
        "Give us an extra hour.",
    ]) {
        assert.equal(physicalLimitNotice(rule), PHYSICAL_NOTICE, `expected notice for: ${rule}`);
    }

    for (const rule of [
        "",
        "   ",
        "Nobody may carry bread uphill.",
        "Everyone must greet the person they like least.",
        "Nobody may spend two hours in a row in the same place.",
        "Nobody may enter the bakery before noon.",
        "Everyone must spend the 13:00 hour somewhere they do not work.",
        "Whoever rides up must ride down again before supper.",
        "No one may ride after 16:00.",
        "Everyone must ride the car at 9:00.",
        "Nobody may carry more than four loaves uphill.",
    ]) {
        assert.equal(physicalLimitNotice(rule), null, `should stay quiet for: ${rule}`);
    }
    assert.equal(physicalLimitNotice(null), null);
    assert.ok(PHYSICAL_NOTICE.includes("five round trips"));
    assert.ok(PHYSICAL_NOTICE.includes("four each way"));
});

test("compareMetrics compares yesterday with today in the fixed metric order", () => {
    const before = {
        missedBoardings: 0,
        turnedAway: 1,
        wishesMet: 9,
        emptySlots: 11,
        lonely: 1,
        maxCrowd: 3,
    };
    const today = {
        missedBoardings: 1,
        turnedAway: 1,
        wishesMet: 10,
        emptySlots: 11,
        lonely: 0,
        maxCrowd: 4,
    };
    const compared = compareMetrics(before, today);
    assert.deepEqual(compared.map((item) => item.key), METRIC_KEYS);
    const deltas = Object.fromEntries(compared.map((item) => [item.key, item.delta]));
    assert.deepEqual(deltas, {
        wishesMet: 1,
        missedBoardings: 1,
        turnedAway: 0,
        emptySlots: 0,
        lonely: -1,
        maxCrowd: 1,
    });
    const directions = Object.fromEntries(compared.map((item) => [item.key, item.direction]));
    assert.deepEqual(directions, {
        wishesMet: "up",
        missedBoardings: "up",
        turnedAway: "same",
        emptySlots: "same",
        lonely: "down",
        maxCrowd: "up",
    });
    for (const item of compared) {
        assert.equal(item.label, METRIC_DEFS[item.key].label);
        assert.equal(item.value, today[item.key]);
        assert.equal(item.previous, before[item.key]);
        assert.equal(item.value - item.previous, item.delta);
    }
});

test("chooseBiggestSurprise picks the largest scaled change and resolves ties earlier", () => {
    const zero = {
        missedBoardings: 0,
        turnedAway: 0,
        wishesMet: 0,
        emptySlots: 0,
        lonely: 0,
        maxCrowd: 0,
    };

    const tie = chooseBiggestSurprise([
        { day: 1, metrics: zero },
        { day: 2, metrics: { ...zero, wishesMet: 8 } },
        { day: 3, metrics: { ...zero, maxCrowd: 2 } },
    ]);
    assert.equal(tie.day, 2);
    assert.equal(tie.metric, "wishesMet");
    assert.equal(tie.from, 0);
    assert.equal(tie.to, 8);
    assert.equal(tie.score, 0.5);
    assert.equal(tie.title, "Biggest surprise: Wishes met rose from 0 to 8 on Day 2.");

    const clearing = chooseBiggestSurprise([
        { day: 1, metrics: zero },
        { day: 2, metrics: { ...zero, wishesMet: 8 } },
        { day: 3, metrics: { ...zero, wishesMet: 8, missedBoardings: 6 } },
    ]);
    assert.equal(clearing.day, 3);
    assert.equal(clearing.metric, "missedBoardings");
    assert.equal(clearing.delta, 6);
    assert.equal(clearing.title, "Biggest surprise: More people were left at the station from 0 to 6 on Day 3.");

    const steady = chooseBiggestSurprise([
        { day: 1, metrics: zero },
        { day: 2, metrics: { ...zero } },
        { day: 3, metrics: { ...zero } },
    ]);
    assert.equal(steady.day, null);
    assert.equal(steady.metric, null);
    assert.equal(steady.score, 0);
    assert.match(steady.title, /no counted number moved/);

    assert.match(chooseBiggestSurprise([{ day: 1, metrics: zero }]).title, /Not enough days/);
    assert.match(chooseBiggestSurprise([]).title, /Not enough days/);
});

test("five-day demo history closes with one timeline and a code-chosen surprise title", () => {
    assert.equal(DEMO_NOTE, "Example, no sign-in needed. Written by hand, not live model output.");
    assert.equal(DEMO_DAYS.length, 5);
    assert.deepEqual(DEMO_DAYS.map((item) => item.day), [1, 2, 3, 4, 5]);
    assert.equal(new Set(DEMO_DAYS.map((item) => item.rule)).size, 5);

    const history = demoHistory();
    assert.equal(history.length, 6);
    assert.equal(history[0].isBaseline, true);

    for (const item of DEMO_DAYS) {
        assert.ok(words(item.reading) <= 20, `Day ${item.day} reading stays within the requested limit`);
        assert.equal(item.residents.length, 8);
        assert.deepEqual(item.residents.map((entry) => entry.id), RESIDENT_IDS);
        for (const entry of item.residents) {
            assert.equal(entry.plan.length, 6);
            assert.equal(entry.plan[0], RESIDENT_BY_ID[entry.id].home);
            assert.ok(OBEYS_VALUES.includes(entry.obeys));
            assert.ok(words(entry.says) > 0 && words(entry.says) <= 20, `Day ${item.day} ${entry.id} speech`);
            assert.ok(!entry.says.startsWith('"') && !entry.says.endsWith('"'), "no doubled quotes");
        }
    }

    assert.deepEqual(
        history.slice(1).map((record) => record.metrics),
        [
            { missedBoardings: 1, turnedAway: 1, wishesMet: 10, emptySlots: 11, lonely: 0, maxCrowd: 4 },
            { missedBoardings: 0, turnedAway: 2, wishesMet: 8, emptySlots: 13, lonely: 0, maxCrowd: 3 },
            { missedBoardings: 1, turnedAway: 3, wishesMet: 8, emptySlots: 14, lonely: 0, maxCrowd: 4 },
            { missedBoardings: 1, turnedAway: 2, wishesMet: 11, emptySlots: 12, lonely: 0, maxCrowd: 3 },
            { missedBoardings: 0, turnedAway: 2, wishesMet: 15, emptySlots: 13, lonely: 0, maxCrowd: 4 },
        ],
    );

    const surprise = chooseBiggestSurprise(history);
    assert.equal(surprise.title, "Biggest surprise: The largest crowd grew from 3 to 4 on Day 1.");
    assert.equal(surprise.day, 1);
    assert.equal(surprise.metric, "maxCrowd");
    assert.equal(surprise.score, 0.25);

    for (const record of history.slice(1)) {
        assert.equal(record.sim.slots.length, 6);
        assert.equal(record.sim.transitions.length, 5);
        assert.equal(Object.keys(record.metrics).length, 6);
        assert.ok(record.events.length >= 1 && record.events.length <= 3);
        assertCapacityInvariant(record.sim);
        assert.equal(record.sim.emptyDetails.length, record.metrics.emptySlots);
        assert.ok(!record.events.join(" ").includes("undefined"));
        assert.ok(!record.events.join(" ").includes("NaN"));
    }
    for (const item of DEMO_DAYS) {
        const normalized = normalizeReply({ reading: item.reading, residents: item.residents });
        assert.deepEqual(normalized.repairs, [], `Day ${item.day} demo replies need no repairs`);
    }

    const text = formatTimelineText(history);
    assert.ok(text.startsWith("ONE CABLE CAR - FIVE DAYS\n"));
    assert.ok(text.includes(surprise.title));
    assert.ok(text.includes("Ordinary day (no rule, written by hand)"));
    for (const item of DEMO_DAYS) {
        assert.ok(text.includes(`Day ${item.day}: ${item.rule}`));
    }
    for (const record of history.slice(1)) {
        const m = record.metrics;
        assert.ok(
            text.includes(
                `Wishes met ${m.wishesMet}/16 | Left at station ${m.missedBoardings} | Turned away ${m.turnedAway} | Empty place slots ${m.emptySlots}/30 | Met nobody ${m.lonely} | Largest crowd ${m.maxCrowd}`,
            ),
        );
    }
    assert.ok(text.endsWith("No score. No correct ending."));
    assert.ok(!text.includes("undefined") && !text.includes("NaN"));
});

test("buildPromptMessages asks for JSON, includes all eight residents and yesterday's counted facts", () => {
    const baseline = createBaseline();
    const system = buildSystemPrompt();
    for (const resident of RESIDENTS) assert.ok(system.includes(resident.id), `${resident.id} in system prompt`);
    assert.ok(system.includes("Never use these stock phrases"));
    assert.ok(system.includes("20 words or fewer"));
    assert.ok(!system.includes("25 words or fewer"));
    assert.ok(system.includes('"obeys"'));
    assert.ok(system.includes("technically"));
    assert.ok(system.includes("quote at most 4 words"));
    assert.ok(system.includes("Do not write eight polite rule-keepers"));
    assert.ok(system.includes("loophole finder"));
    assert.ok(system.includes("Each house fits 3 people"));
    assert.ok(!system.includes("Each house fits only its owner"));

    const dayOne = buildPromptMessages({
        day: 1,
        rule: "Nobody may carry bread uphill.",
        yesterday: baseline,
    });
    assert.equal(dayOne.length, 2);
    assert.deepEqual(dayOne.map((message) => message.role), ["system", "user"]);
    assert.ok(dayOne.every((message) => message.content.includes("JSON")), "every message mentions JSON");
    const user = dayOne[1].content;
    assert.ok(user.includes('TODAY\'S RULE: "Nobody may carry bread uphill."'));
    assert.ok(user.includes("ordinary day, written by hand"));
    assert.ok(user.includes("YESTERDAY'S COUNTED RESULTS: wishes met 9/16; left at the station 0; turned away at full doors 1; empty shared-place slots 11/30; met nobody all day 1; largest crowd in one place 3."));
    for (const resident of RESIDENTS) {
        assert.ok(user.includes(`- ${resident.name}: wishes met`), `${resident.name} facts`);
        assert.ok(user.includes("spent the day at:"));
    }
    assert.ok(!user.includes("undefined") && !user.includes("NaN"));

    const history = demoHistory();
    const dayTwo = buildPromptMessages({
        day: 2,
        rule: "Everyone must greet the person they like least.",
        yesterday: history[1],
    });
    const userTwo = dayTwo[1].content;
    assert.ok(userTwo.includes('YESTERDAY: Day 1. Rule: "Nobody may carry bread uphill."'));
    assert.ok(userTwo.includes("How they read yesterday's rule: No bread may be carried uphill by anyone, in hands or baskets."));
    assert.ok(userTwo.includes("Perpetua: wishes met 0/2"));
    assert.ok(userTwo.includes("left at the station 1 time (wanted the 13:00 car up)"));
    assert.ok(userTwo.includes("Oddny: wishes met 1/2"));
    assert.ok(userTwo.includes("turned away 1 time (at Herb Garden at 13:00)"));
    assert.ok(userTwo.includes("met someone: no, met nobody all day") === false);
    assert.ok(userTwo.includes("spent the day at: Perpetua's house > Bakery > Bakery > Bakery > Bakery > Perpetua's house"));
    assert.ok(!userTwo.includes("undefined") && !userTwo.includes("NaN"));

    const facts = buildResidentFacts(history[5].sim);
    assert.deepEqual(Object.keys(facts), RESIDENT_IDS);
    assert.equal(facts.quirin.missedBoardings.length, 0);
    assert.equal(facts.lovis.turnedAway.length, 1);
    assert.match(facts.lovis.turnedAway[0], /Clinic at 11:00/);
    assert.equal(facts.sunniva.missedBoardings.length, 0);

    const noRule = buildPromptMessages({ day: 3, rule: "   ", yesterday: history[2] });
    assert.ok(noRule[1].content.includes("TODAY'S RULE: none."));
    assert.ok(!noRule[1].content.includes('TODAY\'S RULE: ""'));

    const repaired = buildPromptMessages(
        { day: 2, rule: "Nobody may carry bread uphill.", yesterday: history[1] },
        ["The 'residents' field is missing or not a list."],
    );
    assert.ok(repaired.every((message) => message.content.includes("JSON")));
    assert.ok(repaired[1].content.includes("Your previous answer was rejected."));
    assert.ok(repaired[1].content.includes("The 'residents' field is missing or not a list."));
    assert.ok(repaired[1].content.includes("ONLY one JSON object"));
});
