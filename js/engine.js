// Pure rules, repair, simulation, counting, and prompt text for One Cable Car.
// No DOM, no network, no clock, no randomness. Same input, same output.

import {
    SLOTS,
    RESIDENTS,
    RESIDENT_IDS,
    RESIDENT_BY_ID,
    LOCATIONS,
    LOCATION_BY_ID,
    PUBLIC_LOCATIONS,
    CAR_CAPACITY,
    TOTAL_WISHES,
    MAX_EMPTY_SLOTS,
} from "./town.js";

export const OBEYS_VALUES = Object.freeze(["yes", "no", "technically"]);

const OBEYS_CARD_ORDER = { no: 0, technically: 1, yes: 2 };

/**
 * Order residents for the day cards: rule-breakers ("no") first, then those
 * who bent the rule ("technically"), then rule-keepers, then anyone unknown
 * (the baseline). Ties keep town order.
 */
export function orderResidentsByObeys(residents) {
    const list = Array.isArray(residents) ? residents : [];
    return RESIDENTS.map((resident, index) => {
        const entry = list.find((item) => item && item.id === resident.id);
        const rank =
            entry && Object.prototype.hasOwnProperty.call(OBEYS_CARD_ORDER, entry.obeys)
                ? OBEYS_CARD_ORDER[entry.obeys]
                : 3;
        return { resident, index, rank };
    })
        .sort((a, b) => a.rank - b.rank || a.index - b.index)
        .map((item) => item.resident);
}

export const METRIC_DEFS = Object.freeze({
    wishesMet: { label: "Wishes met", short: "Wishes", max: TOTAL_WISHES, scale: 16, hint: "out of 16" },
    missedBoardings: { label: "Left at the station", short: "Left behind", max: 40, scale: 8, hint: "could not board the car" },
    turnedAway: { label: "Turned away at a full door", short: "Turned away", max: 40, scale: 8, hint: "place was already full" },
    emptySlots: { label: "Empty place slots", short: "Empty slots", max: MAX_EMPTY_SLOTS, scale: 12, hint: "shared places with nobody in them" },
    lonely: { label: "Met nobody all day", short: "Met nobody", max: RESIDENTS.length, scale: 8, hint: "never shared a place" },
    maxCrowd: { label: "Largest crowd in one place", short: "Largest crowd", max: 6, scale: 4, hint: "most people in one place at once" },
});

export const METRIC_KEYS = Object.freeze([
    "wishesMet",
    "missedBoardings",
    "turnedAway",
    "emptySlots",
    "lonely",
    "maxCrowd",
]);

export const PHYSICAL_NOTICE =
    "The timetable and capacities do not change. The cable car still runs five round trips between 7:00 and 19:00 and seats four each way. A rule only changes what people choose to do.";

// ---------------------------------------------------------------------------
// Input repair and checking
// ---------------------------------------------------------------------------

/** Rotated resident order for a day. Day 0 is the ordinary baseline. */
export function rotatedResidents(day) {
    const offset = ((Math.trunc(Number(day) || 0) % RESIDENTS.length) + RESIDENTS.length) % RESIDENTS.length;
    return [...RESIDENTS.slice(offset), ...RESIDENTS.slice(0, offset)];
}

/** One plan repaired to six valid place ids. 7:00 is always the resident's home. */
export function normalizePlan(plan, resident) {
    if (!Array.isArray(plan)) return [...resident.usualDay];
    const fixed = [];
    for (let index = 0; index < SLOTS.length; index += 1) {
        if (index === 0) {
            fixed.push(resident.home);
            continue;
        }
        const placeId = plan[index];
        fixed.push(typeof placeId === "string" && LOCATION_BY_ID[placeId] ? placeId : resident.home);
    }
    return fixed;
}

/** Strict checks for things that cannot be repaired. Word limits are never fatal. */
export function validateModelReply(raw) {
    const errors = [];
    if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
        return { ok: false, errors: ["The answer was not a JSON object."] };
    }
    if (typeof raw.reading !== "string" || raw.reading.trim().length === 0) {
        errors.push("The 'reading' field is missing or empty.");
    }
    if (!Array.isArray(raw.residents) || raw.residents.length === 0) {
        errors.push("The 'residents' field is missing or not a list.");
    } else {
        const usable = raw.residents.filter(
            (entry) =>
                entry &&
                typeof entry === "object" &&
                typeof entry.id === "string" &&
                RESIDENT_BY_ID[entry.id.trim().toLowerCase()] &&
                Array.isArray(entry.plan),
        );
        if (usable.length === 0) {
            errors.push(
                `No listed resident had a plan list. Use these ids: ${RESIDENT_IDS.join(", ")}.`,
            );
        }
    }
    return { ok: errors.length === 0, errors };
}

/** Remove matching quotes around model text (straight, curly or repeated layers). */
export function stripOuterQuotes(text) {
    let value = String(text ?? "").trim();
    const pairs = [
        ['"', '"'],
        ["'", "'"],
        ["“", "”"],
        ["‘", "’"],
    ];
    let changed = true;
    while (changed && value.length >= 2) {
        changed = false;
        for (const [open, close] of pairs) {
            if (value.length > open.length + close.length - 1 && value.startsWith(open) && value.endsWith(close)) {
                value = value.slice(open.length, value.length - close.length).trim();
                changed = true;
                break;
            }
        }
    }
    return value;
}

/**
 * Repair a raw reply into all eight residents in town order.
 * Unknown places become home, a missing plan becomes the usual day,
 * a missing resident gets the usual day, and duplicates keep the first entry.
 */
export function normalizeReply(raw) {
    const source = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
    const reading = typeof source.reading === "string" ? stripOuterQuotes(source.reading) : "";
    const entries = Array.isArray(source.residents) ? source.residents : [];
    const byId = new Map();
    const repairs = [];

    entries.forEach((entry, index) => {
        if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
            repairs.push(`Ignored resident entry ${index + 1}: it was not an object.`);
            return;
        }
        const id = typeof entry.id === "string" ? entry.id.trim().toLowerCase() : "";
        if (!RESIDENT_BY_ID[id]) {
            repairs.push(`Ignored resident entry ${index + 1}: unknown id.`);
            return;
        }
        if (byId.has(id)) {
            repairs.push(`Kept the first entry for ${RESIDENT_BY_ID[id].name} and ignored a duplicate.`);
            return;
        }
        byId.set(id, entry);
    });

    const residents = RESIDENTS.map((resident) => {
        const entry = byId.get(resident.id);
        if (!entry) {
            repairs.push(`${resident.name} was missing; filled in with the usual day.`);
            return {
                id: resident.id,
                plan: [...resident.usualDay],
                obeys: null,
                says: "",
            };
        }

        const plan = normalizePlan(entry.plan, resident);
        if (!Array.isArray(entry.plan)) {
            repairs.push(`${resident.name}'s plan was not a list; used the usual day.`);
        } else {
            let changed = entry.plan.length !== SLOTS.length || entry.plan[0] !== resident.home;
            for (let index = 1; index < SLOTS.length; index += 1) {
                if (entry.plan[index] !== plan[index]) changed = true;
            }
            if (changed) {
                repairs.push(
                    `${resident.name}'s plan was repaired: missing or unknown places became home, and 7:00 is home.`,
                );
            }
        }

        const rawObeys = typeof entry.obeys === "string" ? entry.obeys.trim().toLowerCase() : "";
        let obeys = rawObeys;
        if (!OBEYS_VALUES.includes(obeys)) {
            obeys = "no";
            repairs.push(`${resident.name}'s 'obeys' value was not yes, no or technically; set to no.`);
        }

        let says = "";
        if (typeof entry.says === "string") {
            says = stripOuterQuotes(entry.says);
        } else if (entry.says !== undefined) {
            repairs.push(`${resident.name}'s 'says' was not text; left empty.`);
        }

        return { id: resident.id, plan, obeys, says };
    });

    return { reading, residents, repairs };
}

/** Turn normalized residents into the plan map that simulate() takes. */
export function planMapFromResidents(residents) {
    const map = {};
    for (const resident of RESIDENTS) {
        const found = Array.isArray(residents) ? residents.find((item) => item && item.id === resident.id) : null;
        map[resident.id] = found && Array.isArray(found.plan) ? found.plan : undefined;
    }
    return map;
}

// ---------------------------------------------------------------------------
// Simulation
// ---------------------------------------------------------------------------

/**
 * Run one day. `day` rotates the resident order fairly: day 0 is the baseline,
 * day 1 starts with the second resident, day 2 with the third, and so on.
 */
export function simulate(planMap, day = 0) {
    const dayNumber = Number.isFinite(Number(day)) ? Math.max(0, Math.trunc(Number(day))) : 0;
    const safeMap = planMap && typeof planMap === "object" ? planMap : {};
    const plans = {};
    for (const resident of RESIDENTS) {
        plans[resident.id] = normalizePlan(safeMap[resident.id], resident);
    }

    const ordered = rotatedResidents(dayNumber);
    const at = {};
    const occupancy = Object.fromEntries(LOCATIONS.map((place) => [place.id, 0]));
    for (const resident of RESIDENTS) {
        at[resident.id] = plans[resident.id][0];
        occupancy[at[resident.id]] += 1;
    }

    const slots = [];
    const transitions = [];

    const makeSlot = (index) => {
        const byLocation = Object.fromEntries(LOCATIONS.map((place) => [place.id, []]));
        const atNow = {};
        for (const resident of RESIDENTS) {
            const placeId = at[resident.id];
            atNow[resident.id] = placeId;
            byLocation[placeId].push(resident.id);
        }
        return {
            index,
            time: SLOTS[index].time,
            at: atNow,
            byLocation,
            occupancy: Object.fromEntries(
                LOCATIONS.map((place) => [place.id, byLocation[place.id].length]),
            ),
            emptyPublic: PUBLIC_LOCATIONS.filter((place) => byLocation[place.id].length === 0).map(
                (place) => place.id,
            ),
        };
    };

    slots.push(makeSlot(0));

    for (let step = 0; step < SLOTS.length - 1; step += 1) {
        const fromTime = SLOTS[step].time;
        const toTime = SLOTS[step + 1].time;

        // Line up everyone who wants to cross the valley, in rotated resident order.
        const queues = { up: [], down: [] };
        for (const resident of ordered) {
            const from = at[resident.id];
            const dest = plans[resident.id][step + 1];
            if (dest === from) continue;
            const fromVillage = LOCATION_BY_ID[from].village;
            const destVillage = LOCATION_BY_ID[dest].village;
            if (fromVillage === destVillage) continue;
            const direction = destVillage === "upper" ? "up" : "down";
            queues[direction].push({
                id: resident.id,
                from,
                dest,
                boarded: false,
                turnedAway: false,
            });
        }
        for (const direction of ["up", "down"]) {
            queues[direction].forEach((item, index) => {
                if (index < CAR_CAPACITY) item.boarded = true;
            });
        }

        // Move people one at a time in the same fair order. A move only
        // happens when the destination still has room; otherwise the person
        // turns back at the door and stays where they were.
        const turnedAway = [];
        for (const resident of ordered) {
            const from = at[resident.id];
            const dest = plans[resident.id][step + 1];
            if (dest === from) continue;
            const fromVillage = LOCATION_BY_ID[from].village;
            const destVillage = LOCATION_BY_ID[dest].village;
            const crossing = fromVillage !== destVillage;
            let queueItem = null;

            if (crossing) {
                const direction = destVillage === "upper" ? "up" : "down";
                queueItem = queues[direction].find((item) => item.id === resident.id) || null;
                if (!queueItem || !queueItem.boarded) continue;
            }

            const capacity = LOCATION_BY_ID[dest].capacity;
            if (occupancy[dest] < capacity) {
                occupancy[from] -= 1;
                occupancy[dest] += 1;
                at[resident.id] = dest;
            } else {
                turnedAway.push({
                    id: resident.id,
                    name: RESIDENT_BY_ID[resident.id].name,
                    from,
                    fromName: LOCATION_BY_ID[from].name,
                    dest,
                    destName: LOCATION_BY_ID[dest].name,
                    direction: crossing ? (destVillage === "upper" ? "up" : "down") : "walk",
                    boarded: Boolean(queueItem && queueItem.boarded),
                });
                if (queueItem) queueItem.turnedAway = true;
            }
        }

        const finishQueue = (direction) =>
            queues[direction].map((item) => ({
                ...item,
                direction,
                name: RESIDENT_BY_ID[item.id].name,
                fromName: LOCATION_BY_ID[item.from].name,
                destName: LOCATION_BY_ID[item.dest].name,
            }));

        const upQueue = finishQueue("up");
        const downQueue = finishQueue("down");
        const missedByDirection = {
            up: upQueue.filter((item) => !item.boarded).map((item) => item.id),
            down: downQueue.filter((item) => !item.boarded).map((item) => item.id),
        };
        const missedIds = [...missedByDirection.up, ...missedByDirection.down];

        transitions.push({
            fromIndex: step,
            toIndex: step + 1,
            fromTime,
            toTime,
            upQueue,
            downQueue,
            missedByDirection,
            missedIds,
            missedCount: missedIds.length,
            turnedAway,
        });

        slots.push(makeSlot(step + 1));
    }

    const metrics = {
        missedBoardings: 0,
        turnedAway: 0,
        wishesMet: 0,
        emptySlots: 0,
        lonely: 0,
        maxCrowd: 0,
    };

    for (const transition of transitions) {
        metrics.missedBoardings += transition.missedCount;
        metrics.turnedAway += transition.turnedAway.length;
    }

    const wishesByResident = {};
    const metSomeone = {};
    const lonelyIds = [];

    for (const resident of RESIDENTS) {
        const visited = new Set(slots.map((slot) => slot.at[resident.id]));
        const met = [];
        const missed = [];
        for (const wish of resident.wishes) {
            if (visited.has(wish.placeId)) met.push(wish);
            else missed.push(wish);
        }
        metrics.wishesMet += met.length;
        wishesByResident[resident.id] = {
            met,
            missed,
            metCount: met.length,
            total: resident.wishes.length,
            text: met.length ? met.map((wish) => wish.text) : [],
            missedText: missed.length ? missed.map((wish) => wish.text) : [],
        };

        const alone = slots.every((slot) => slot.occupancy[slot.at[resident.id]] <= 1);
        metSomeone[resident.id] = !alone;
        if (alone) lonelyIds.push(resident.id);
    }

    metrics.lonely = lonelyIds.length;

    const emptyDetails = [];
    let maxCrowdDetail = null;
    for (const slot of slots) {
        for (const place of PUBLIC_LOCATIONS) {
            if (slot.occupancy[place.id] === 0) {
                metrics.emptySlots += 1;
                emptyDetails.push({ slot: slot.index, time: slot.time, locationId: place.id });
            }
        }
        for (const place of LOCATIONS) {
            if (slot.occupancy[place.id] > metrics.maxCrowd) {
                metrics.maxCrowd = slot.occupancy[place.id];
                maxCrowdDetail = {
                    slot: slot.index,
                    time: slot.time,
                    locationId: place.id,
                    count: metrics.maxCrowd,
                };
            }
        }
    }

    return {
        day: dayNumber,
        rotationOffset: dayNumber % RESIDENTS.length,
        orderedIds: ordered.map((resident) => resident.id),
        plans,
        slots,
        transitions,
        metrics,
        wishesByResident,
        metSomeone,
        lonelyIds,
        emptyDetails,
        maxCrowdDetail,
    };
}

/** Simulate the hand-written ordinary day, used as the baseline for every game. */
export function createBaseline() {
    const planMap = Object.fromEntries(RESIDENTS.map((resident) => [resident.id, [...resident.usualDay]]));
    const sim = simulate(planMap, 0);
    return {
        day: 0,
        isBaseline: true,
        rule: "",
        reading: "",
        residents: RESIDENTS.map((resident) => ({
            id: resident.id,
            plan: [...resident.usualDay],
            obeys: null,
            says: "",
        })),
        sim,
        metrics: sim.metrics,
        events: buildEvents(sim),
    };
}

// ---------------------------------------------------------------------------
// Events, comparisons, surprise, timeline
// ---------------------------------------------------------------------------

function nameList(names) {
    if (names.length === 0) return "";
    if (names.length === 1) return names[0];
    if (names.length === 2) return `${names[0]} and ${names[1]}`;
    return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

function people(count) {
    return `${count} ${count === 1 ? "person" : "people"}`;
}

function times(count) {
    return `${count} ${count === 1 ? "time" : "times"}`;
}

export const EVENT_LIMIT = 3;
export const QUIET_DAY_EVENT = "A quiet day. The rule changed less than you might think.";

function lowerFirst(text) {
    const value = String(text ?? "");
    return value ? value[0].toLowerCase() + value.slice(1) : value;
}

/** Ordered list of the residents each person shared a place with at any hour. */
export function metWithMap(sim) {
    const result = {};
    const slots = Array.isArray(sim?.slots) ? sim.slots : [];
    for (const resident of RESIDENTS) {
        const met = new Set();
        for (const slot of slots) {
            const place = slot.at?.[resident.id];
            if (!place || (slot.occupancy?.[place] ?? 0) <= 1) continue;
            for (const otherId of RESIDENT_IDS) {
                if (otherId !== resident.id && slot.at[otherId] === place) met.add(otherId);
            }
        }
        result[resident.id] = RESIDENT_IDS.filter((id) => met.has(id));
    }
    return result;
}

function missedBoardingsList(sim) {
    const list = [];
    const transitions = Array.isArray(sim?.transitions) ? sim.transitions : [];
    for (const transition of transitions) {
        for (const direction of ["up", "down"]) {
            const queue = direction === "up" ? transition.upQueue : transition.downQueue;
            for (const item of queue || []) {
                if (!item.boarded) list.push({ ...item, direction, toTime: transition.toTime });
            }
        }
    }
    return list;
}

function visitedPublicPlaces(sim) {
    const visited = new Set();
    const slots = Array.isArray(sim?.slots) ? sim.slots : [];
    for (const place of PUBLIC_LOCATIONS) {
        if (slots.some((slot) => (slot.occupancy?.[place.id] ?? 0) > 0)) visited.add(place.id);
    }
    return visited;
}

/**
 * Pure notability score for one event candidate.
 * `magnitude` is the counted size of the event (people, wishes, places).
 * A change from yesterday (changed: true) gets a firm boost, so a change is
 * chosen before a steady fact of the same size.
 */
export function scoreEvent(candidate = {}) {
    const magnitude = Number(candidate?.magnitude);
    if (!Number.isFinite(magnitude) || magnitude <= 0) return 0;
    return candidate.changed ? magnitude * 2 + 4 : magnitude;
}

/**
 * Pure ranking of event candidates. Highest score first; ties keep the order
 * in which the candidates were built. When nothing happened, returns the
 * single quiet-day line.
 */
export function rankEvents(candidates, limit = EVENT_LIMIT) {
    const list = Array.isArray(candidates) ? candidates : [];
    const max = Number.isFinite(Number(limit)) && Number(limit) > 0 ? Math.trunc(Number(limit)) : EVENT_LIMIT;
    const ranked = list
        .map((candidate, index) => ({ candidate, index, score: scoreEvent(candidate) }))
        .filter((item) => item.score > 0)
        .sort((a, b) => b.score - a.score || a.index - b.index)
        .slice(0, max);
    if (ranked.length === 0) {
        return [{ kind: "quiet", magnitude: 0, changed: false, text: QUIET_DAY_EVENT, score: 0 }];
    }
    return ranked.map(({ candidate, score }) => ({ ...candidate, score }));
}

/**
 * Build up to three people-centred event sentences from counted values only.
 * Every candidate comes from the simulation; when `previousSim` is given,
 * changes from yesterday are scored higher and chosen first. Sentences that
 * say nothing happened are never emitted; a truly empty day gets one quiet line.
 */
export function buildEvents(sim, previousSim = null, limit = EVENT_LIMIT) {
    if (!sim || typeof sim !== "object") return [QUIET_DAY_EVENT];
    const candidates = [];
    const add = (kind, magnitude, changed, text) => {
        if (!text) return;
        candidates.push({ kind, magnitude, changed: Boolean(changed), text, order: candidates.length });
    };
    const previous = previousSim && Array.isArray(previousSim.slots) ? previousSim : null;

    // 1. Wishes met yesterday but missed today.
    if (previous) {
        for (const resident of RESIDENTS) {
            const before = previous.wishesByResident?.[resident.id];
            const now = sim.wishesByResident?.[resident.id];
            if (!before || !now) continue;
            const beforeMet = new Set(before.met.map((wish) => wish.id));
            for (const wish of now.missed) {
                if (!beforeMet.has(wish.id)) continue;
                const had = wish.short || lowerFirst(wish.text);
                add(
                    "wish-lost",
                    6,
                    true,
                    `${resident.name} had ${had} yesterday. Today ${resident.pronoun || "they"} did not.`,
                );
            }
        }
    }

    // 2. People left at the station and the wish that slipped away because of it.
    const prevMissed = new Set(missedBoardingsList(previous).map((item) => item.id));
    for (const item of missedBoardingsList(sim)) {
        const missedWishes = (sim.wishesByResident?.[item.id]?.missed || []).filter(
            (wish) => wish.placeId === item.dest,
        );
        const changed = Boolean(previous) && !prevMissed.has(item.id);
        if (missedWishes.length > 0) {
            for (const wish of missedWishes) {
                add(
                    "missed-wish",
                    7,
                    changed,
                    `${item.name} missed the ${item.toTime} car ${item.direction} and could not ${lowerFirst(wish.text)}.`,
                );
            }
        } else {
            add(
                "missed-car",
                4,
                changed,
                `${item.name} missed the ${item.toTime} car ${item.direction} and stayed at ${item.fromName}.`,
            );
        }
    }

    // 3. People turned away at a full door, with the place.
    const prevTurned = new Set(
        (previous?.transitions || []).flatMap((transition) => transition.turnedAway.map((item) => item.id)),
    );
    for (const transition of sim.transitions || []) {
        for (const item of transition.turnedAway || []) {
            const changed = Boolean(previous) && !prevTurned.has(item.id);
            add(
                "turned-away",
                5,
                changed,
                `${item.name} was turned away at ${item.destName} at ${transition.toTime}. ${item.destName} was full.`,
            );
        }
    }

    // 4. People whose company changed a lot compared with yesterday.
    if (previous) {
        const beforeMet = metWithMap(previous);
        const nowMet = metWithMap(sim);
        for (const resident of RESIDENTS) {
            const now = nowMet[resident.id];
            const before = beforeMet[resident.id];
            const beforeSet = new Set(before);
            const nowSet = new Set(now);
            const added = now.filter((id) => !beforeSet.has(id));
            const removed = before.filter((id) => !nowSet.has(id));
            const diff = added.length + removed.length;
            if (diff < 2) continue;
            const addedNames = nameList(added.map((id) => RESIDENT_BY_ID[id].name));
            const removedNames = nameList(removed.map((id) => RESIDENT_BY_ID[id].name));
            let text;
            if (added.length && removed.length) {
                text = `${resident.name} met ${addedNames} today instead of ${removedNames}.`;
            } else if (added.length) {
                text = `${resident.name} met ${addedNames} today, people ${resident.pronoun || "they"} had not met yesterday.`;
            } else {
                text = `${resident.name} did not meet ${removedNames} today, though ${resident.pronoun || "they"} did yesterday.`;
            }
            add("met-changed", 2 + diff, true, text);
        }
    }

    // 5. Shared places nobody set foot in all day.
    const visited = visitedPublicPlaces(sim);
    const prevVisited = previous ? visitedPublicPlaces(previous) : null;
    for (const place of PUBLIC_LOCATIONS) {
        if (visited.has(place.id)) continue;
        const changed = Boolean(prevVisited) && prevVisited.has(place.id);
        add("place-empty", 3, changed, `Nobody set foot in the ${place.name} all day.`);
    }

    // 6. The busiest place of the day.
    const detail = sim.maxCrowdDetail;
    if (detail && detail.count >= 2) {
        const place = LOCATION_BY_ID[detail.locationId];
        if (place) {
            const changed = Boolean(previous) && detail.count > Number(previous.metrics?.maxCrowd ?? 0);
            add("crowd", 1 + detail.count, changed, `${people(detail.count)} crowded into ${place.name} at ${detail.time}.`);
        }
    }

    // 7. People who met nobody all day.
    const prevLonely = new Set(previous?.lonelyIds || []);
    for (const id of sim.lonelyIds || []) {
        const resident = RESIDENT_BY_ID[id];
        if (!resident) continue;
        const changed = Boolean(previous) && !prevLonely.has(id);
        add("lonely", 2, changed, `${resident.name} met nobody all day.`);
    }

    return rankEvents(candidates, limit).map((item) => item.text);
}

/** Compare two metric sets. Positive delta means more, negative means fewer. */
export function compareMetrics(previous, current) {
    return METRIC_KEYS.map((key) => {
        const value = Number(current?.[key] ?? 0);
        const before = Number(previous?.[key] ?? 0);
        const delta = value - before;
        return {
            key,
            label: METRIC_DEFS[key].label,
            short: METRIC_DEFS[key].short,
            value,
            previous: before,
            delta,
            direction: delta > 0 ? "up" : delta < 0 ? "down" : "same",
        };
    });
}

const SURPRISE_PHRASES = {
    missedBoardings: {
        up: "More people were left at the station",
        down: "Fewer people were left at the station",
    },
    turnedAway: {
        up: "More people turned away at full doors",
        down: "Fewer people turned away at full doors",
    },
    wishesMet: {
        up: "Wishes met rose",
        down: "Wishes met fell",
    },
    emptySlots: {
        up: "Empty place slots rose",
        down: "Empty place slots fell",
    },
    lonely: {
        up: "More residents met nobody all day",
        down: "Fewer residents met nobody all day",
    },
    maxCrowd: {
        up: "The largest crowd grew",
        down: "The largest crowd shrank",
    },
};

/**
 * Pick the single biggest day-to-day move across the five counted metrics.
 * Each change is divided by a fixed scale so counts with different ranges can
 * be compared honestly. Ties go to the earlier day and the metric order above.
 */
export function chooseBiggestSurprise(days) {
    if (!Array.isArray(days) || days.length < 2) {
        return {
            title: "Not enough days to compare yet.",
            day: null,
            dayIndex: null,
            metric: null,
            metricLabel: "",
            delta: 0,
            from: 0,
            to: 0,
            score: 0,
            direction: "same",
        };
    }

    let best = null;
    for (let index = 1; index < days.length; index += 1) {
        const previous = days[index - 1];
        const current = days[index];
        for (const key of METRIC_KEYS) {
            const from = Number(previous?.metrics?.[key] ?? 0);
            const to = Number(current?.metrics?.[key] ?? 0);
            const delta = to - from;
            if (delta === 0) continue;
            const score = Math.abs(delta) / METRIC_DEFS[key].scale;
            if (!best || score > best.score + 1e-9) {
                best = {
                    day: current.day ?? index,
                    dayIndex: index,
                    metric: key,
                    metricLabel: METRIC_DEFS[key].label,
                    delta,
                    from,
                    to,
                    score,
                    direction: delta > 0 ? "up" : "down",
                };
            }
        }
    }

    if (!best) {
        return {
            title: "Biggest surprise: no counted number moved between days. The five days held steady.",
            day: null,
            dayIndex: null,
            metric: null,
            metricLabel: "",
            delta: 0,
            from: 0,
            to: 0,
            score: 0,
            direction: "same",
        };
    }

    const phrase = SURPRISE_PHRASES[best.metric][best.direction];
    return {
        ...best,
        title: `Biggest surprise: ${phrase} from ${best.from} to ${best.to} on Day ${best.day}.`,
    };
}

/** The plain-text version copied by the "Copy result" button. */
export function formatTimelineText(days) {
    const surprise = chooseBiggestSurprise(days);
    const lines = ["ONE CABLE CAR - FIVE DAYS", surprise.title, ""];
    for (const record of days) {
        if (record.isBaseline) {
            lines.push("Ordinary day (no rule, written by hand)");
        } else {
            lines.push(`Day ${record.day}: ${record.rule ? record.rule : "No rule"}`);
            if (record.reading) lines.push(`  How they read it: ${record.reading}`);
        }
        const metrics = record.metrics;
        lines.push(
            `  Wishes met ${metrics.wishesMet}/${TOTAL_WISHES} | Left at station ${metrics.missedBoardings} | Turned away ${metrics.turnedAway} | Empty place slots ${metrics.emptySlots}/${MAX_EMPTY_SLOTS} | Met nobody ${metrics.lonely} | Largest crowd ${metrics.maxCrowd}`,
        );
        lines.push("");
    }
    lines.push("No score. No correct ending.");
    return lines.join("\n");
}

// ---------------------------------------------------------------------------
// Physical-limit notice
// ---------------------------------------------------------------------------

const PHYSICAL_PATTERNS = [
    /\b(all night|overnight|24 hours?|24\/7|around the clock|non-?stop|forever|endless(ly)?)\b/i,
    /\b(never (stop|stops|close|closes|rest|sleeps)|every (hour|minute)|all (night|day) long)\b/i,
    /\b(car|cable car|tram|gondola)\b[^.!?]{0,45}\b(all day|every hour|hourly|more often|more rides?|more trips?|extra rides?|after 19|after seven|before 7|before seven|until midnight|till midnight)\b/i,
    /\b(run|runs|running|go|goes|operate|operates|open|stays open)\b[^.!?]{0,25}\b(all night|all day|every hour|hourly|midnight|24 hours?)\b/i,
    /\b(extra|another|more|seventh|7th|longer|additional)\b[^.!?]{0,12}\bhours?\b/i,
    /\b(extend|shorten|lengthen|change|cut)\b[^.!?]{0,20}\b(day|timetable|schedule|hours?|service)\b/i,
    /\b(more than (four|4)|five|5|six|6|seven|7|eight|8|nine|9|ten|10)\b[^.!?]{0,20}\b(people|riders|passengers|seats?)\b/i,
    /\b(seats?|room for|fit)\b[^.!?]{0,18}\b(five|5|six|6|seven|7|eight|8|nine|9|ten|10|more than (four|4))\b/i,
    /\b(extra|more|bigger|second|third|another|two|three|double|larger)\b[^.!?]{0,15}\b(seats?|cars?|cabins?|cable cars?|rides?|trips?|trains?)\b/i,
    /\b(raise|change|increase|remove|lift|ignore|scrap)\b[^.!?]{0,25}\b(capacity|capacities|limit|limits|seats?|timetable|schedule|hours?|curfew)\b/i,
    /\b(unlimited|no limit|no cap|without limit|standing room|everyone (can|may|should) ride|all eight (can|may|should) ride|eight (people|riders) (can|may|should) ride)\b/i,
    /\b(all eight|all 8|everyone|everybody|eight people|8 people)\b[^.!?]{0,24}\b(fit|fits|at once|together|same car|in one car|in the car|in a single|in one trip)\b/i,
    /\b(capacity|capacities|seats?)\b[^.!?]{0,20}\b(doubled?|tripled?|raised?|increased?|removed?|unlimited|bigger|more)\b/i,
];

/**
 * Return the fixed-limits notice when a rule tries to change the timetable,
 * the car, or a capacity. Returns null for ordinary behaviour rules.
 */
export function physicalLimitNotice(rule) {
    const text = String(rule ?? "").trim();
    if (!text) return null;
    return PHYSICAL_PATTERNS.some((pattern) => pattern.test(text)) ? PHYSICAL_NOTICE : null;
}

// ---------------------------------------------------------------------------
// Prompt text for the model
// ---------------------------------------------------------------------------

export function buildResidentFacts(sim) {
    const facts = {};
    for (const resident of RESIDENTS) {
        const actual = sim.slots.map((slot) => LOCATION_BY_ID[slot.at[resident.id]].name);
        const wish = sim.wishesByResident[resident.id];
        const missed = [];
        const turned = [];
        for (const transition of sim.transitions) {
            for (const direction of ["up", "down"]) {
                const queue = direction === "up" ? transition.upQueue : transition.downQueue;
                for (const item of queue) {
                    if (item.id === resident.id && !item.boarded) {
                        missed.push(`wanted the ${transition.toTime} car ${direction}`);
                    }
                }
            }
            for (const item of transition.turnedAway) {
                if (item.id === resident.id) {
                    turned.push(
                        `at ${LOCATION_BY_ID[item.dest].name} at ${transition.toTime}`,
                    );
                }
            }
        }

        const wishText = `wishes met ${wish.met.length}/${wish.total}`;
        const wishMet = wish.met.length ? ` (reached: ${wish.met.map((w) => w.text).join("; ")})` : "";
        const wishMissed = wish.missed.length
            ? `; missed wishes: ${wish.missed.map((w) => w.text).join("; ")}`
            : "";
        const missedText = missed.length ? ` (${missed.join("; ")})` : "";
        const turnedText = turned.length ? ` (${turned.join("; ")})` : "";
        const metText = sim.metSomeone[resident.id] ? "yes" : "no, met nobody all day";

        facts[resident.id] = {
            id: resident.id,
            name: resident.name,
            actual,
            missedBoardings: missed,
            turnedAway: turned,
            metSomeone: sim.metSomeone[resident.id],
            wishesMet: wish.met.length,
            wishesTotal: wish.total,
            text: `${resident.name}: ${wishText}${wishMet}${wishMissed}; left at the station ${times(missed.length)}${missedText}; turned away ${times(turned.length)}${turnedText}; met someone: ${metText}; spent the day at: ${actual.join(" > ")}`,
        };
    }
    return facts;
}

function residentPromptLine(resident) {
    const wishes = resident.wishes
        .map((wish) => `${wish.text} (${wish.placeId})`)
        .join("; ");
    return `- ${resident.id} (${resident.name}), home ${resident.home}, works at ${resident.work}. Voice: ${resident.voice} Personality: ${resident.personality} Wishes: ${wishes}. Usual day: ${resident.usualDay.join(" > ")}.`;
}

export function buildSystemPrompt() {
    const placeLines = [
        "PLACE IDS",
        "Upper village: home-oddny, home-lovis, home-tovald, home-quirin, observatory (capacity 4), herb-garden (capacity 4).",
        "Lower village: home-basile, home-mirela, home-sunniva, home-perpetua, bakery (capacity 3), school (capacity 6), clinic (capacity 2).",
        "Each house fits 3 people: its owner and up to two guests, so residents may visit each other at home. The five shared places are observatory, herb-garden, bakery, school and clinic.",
    ];
    return [
        "You write one day for ONE CABLE CAR, a quiet mountain-village timetable game. Reply with a single JSON object only. No markdown, no code fence, no words outside the JSON.",
        "",
        "THE FIXED VILLAGE",
        "Upper village sits high on the mountain. Lower village sits in the valley. One red cable car is the only link between them.",
        "Hours, in order: 7:00, 9:00, 11:00, 13:00, 16:00, 19:00. A plan is an array of 6 place ids in that order. Slot 0 (7:00) is ALWAYS the resident's own home id. Use only exact place ids from the lists below.",
        "Between each pair of hours the cable car makes one round trip. It seats 4 people going up and 4 people going down. A place that is full turns people away at the door. The six hours, the five round trips, the four seats and every capacity never change.",
        "A rule is words that people may obey, bend or break. It cannot change the timetable, the car or any capacity. If a rule asks for a physical change (for example \"the car runs all night\"), residents may argue with the words, but plans still use only the 6 fixed hours and the fixed places.",
        "",
        ...placeLines,
        "",
        "RESIDENTS",
        ...RESIDENTS.map(residentPromptLine),
        "",
        "HOW TO WRITE EACH RESIDENT",
        "- Give every resident a different sentence shape and the vocabulary from their own Voice line. No two residents may share a catchphrase, a joke or the same sentence opening.",
        "- No balanced reassurance, no therapy tone, no proverbs, no emoji. Never use these stock phrases: \"rules are rules\", \"at the end of the day\", \"we are all in this together\", \"it is what it is\", \"together we can\", \"the rule is clear\", \"I suppose\".",
        "- Basile alone may use the single word \"technically\"; nobody else should.",
        "- reading: how the residents understood today's rule, 20 words or fewer, plain English.",
        "- says: what this resident says about today's rule, 20 words or fewer, in their own voice. Keep it spoken, specific and in character. Do not repeat the rule text in full: if a resident quotes the rule, quote at most 4 words, never the whole sentence.",
        "- obeys: \"yes\" when they keep the rule, \"no\" when they break or ignore it, \"technically\" when they bend the wording and claim they kept it.",
        "- Not all eight should quietly obey. It is funnier and truer when a resident whose personality bends or breaks rules (the loophole finder, the grumbler) bends or breaks it whenever they have an excuse. Do not write eight polite rule-keepers.",
        "- Do not wrap says or reading in quotation marks; write the words only.",
        "- A plan is what each resident chooses to do, not what happens. They may plan to cross the village, but the car seats only 4 each way and full places turn people away, so plans can fail. A wish counts only if the person actually gets into that place.",
        "- Use yesterday's counted facts. A resident who was left at the station, turned away, met nobody or missed a wish should learn or adapt in a way that fits their own personality. Not everyone reacts the same way.",
        "",
        "OUTPUT",
        "Reply with a single JSON object in exactly this shape:",
        "{\"reading\":\"...\",\"residents\":[{\"id\":\"oddny\",\"plan\":[\"home-oddny\",\"...\",\"...\",\"...\",\"...\",\"home-oddny\"],\"obeys\":\"yes|no|technically\",\"says\":\"...\"}]}",
        `Include all eight ids exactly once: ${RESIDENT_IDS.join(", ")}. Use only valid place ids. Keep every word in English.`,
    ].join("\n");
}

/**
 * Messages for one day request. `repairErrors` is set for the single retry
 * after an answer fails the shape check.
 */
export function buildPromptMessages(context, repairErrors = null) {
    const day = context?.day ?? 1;
    const rule = String(context?.rule ?? "").trim();
    const yesterday = context?.yesterday || createBaseline();
    const facts = buildResidentFacts(yesterday.sim || simulate({}, 0));
    const metrics = yesterday.metrics || yesterday.sim?.metrics || {};

    const lines = [
        `Write Day ${day} of 5.`,
        rule
            ? `TODAY'S RULE: "${rule}"`
            : "TODAY'S RULE: none. No rule is in force today. Each resident chooses freely, using yesterday's counts.",
        "",
        yesterday.isBaseline
            ? "YESTERDAY: an ordinary day, written by hand (no rule, no model request)."
            : `YESTERDAY: Day ${yesterday.day}. Rule: "${yesterday.rule || "no rule"}"`,
    ];
    if (yesterday.reading) lines.push(`How they read yesterday's rule: ${yesterday.reading}`);
    lines.push(
        `YESTERDAY'S COUNTED RESULTS: wishes met ${metrics.wishesMet ?? 0}/${TOTAL_WISHES}; left at the station ${metrics.missedBoardings ?? 0}; turned away at full doors ${metrics.turnedAway ?? 0}; empty shared-place slots ${metrics.emptySlots ?? 0}/${MAX_EMPTY_SLOTS}; met nobody all day ${metrics.lonely ?? 0}; largest crowd in one place ${metrics.maxCrowd ?? 0}.`,
        "",
        "WHAT EACH RESIDENT MEASURED YESTERDAY (engine counts, not opinions):",
        ...RESIDENTS.map((resident) => `- ${facts[resident.id].text}`),
        "",
        rule
            ? `Today every resident reacts to this rule: "${rule}" Make all eight voices different.`
            : "Today there is no rule. Let each resident choose a day that fits their own personality and yesterday's counts. Make all eight voices different.",
        "Reply with the JSON object only.",
    );

    if (Array.isArray(repairErrors) && repairErrors.length > 0) {
        lines.push(
            "",
            `Your previous answer was rejected. Problems: ${repairErrors.join(" ")} Reply again with ONLY one JSON object in the exact required shape. It must contain a non-empty string "reading" and a "residents" array with at least one listed resident id and a plan list.`,
        );
    }

    return [
        { role: "system", content: buildSystemPrompt() },
        { role: "user", content: lines.join("\n") },
    ];
}
