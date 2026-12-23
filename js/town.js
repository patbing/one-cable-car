// Hand-written village, residents, and rules for One Cable Car.
// Everything here is fixed story data. The engine never fetches or changes it.

export const MODEL = "openai/gpt-6-luna";

export const SLOTS = [
    { time: "7:00" },
    { time: "9:00" },
    { time: "11:00" },
    { time: "13:00" },
    { time: "16:00" },
    { time: "19:00" },
];

export const VILLAGES = {
    upper: { id: "upper", name: "Upper", station: "Upper station" },
    lower: { id: "lower", name: "Lower", station: "Lower station" },
};

export const CAR_CAPACITY = 4;

export const LOCATIONS = [
    // Upper village: four houses and two shared places.
    { id: "home-oddny", name: "Oddny's house", shortName: "Oddny's", village: "upper", kind: "home", capacity: 3, owner: "oddny" },
    { id: "home-lovis", name: "Lovis's house", shortName: "Lovis's", village: "upper", kind: "home", capacity: 3, owner: "lovis" },
    { id: "home-tovald", name: "Tovald's house", shortName: "Tovald's", village: "upper", kind: "home", capacity: 3, owner: "tovald" },
    { id: "home-quirin", name: "Quirin's house", shortName: "Quirin's", village: "upper", kind: "home", capacity: 3, owner: "quirin" },
    { id: "observatory", name: "Observatory", village: "upper", kind: "public", capacity: 4 },
    { id: "herb-garden", name: "Herb Garden", village: "upper", kind: "public", capacity: 4 },

    // Lower village: four houses and three shared places.
    { id: "home-basile", name: "Basile's house", shortName: "Basile's", village: "lower", kind: "home", capacity: 3, owner: "basile" },
    { id: "home-mirela", name: "Mirela's house", shortName: "Mirela's", village: "lower", kind: "home", capacity: 3, owner: "mirela" },
    { id: "home-sunniva", name: "Sunniva's house", shortName: "Sunniva's", village: "lower", kind: "home", capacity: 3, owner: "sunniva" },
    { id: "home-perpetua", name: "Perpetua's house", shortName: "Perpetua's", village: "lower", kind: "home", capacity: 3, owner: "perpetua" },
    { id: "bakery", name: "Bakery", village: "lower", kind: "public", capacity: 3 },
    { id: "school", name: "School", village: "lower", kind: "public", capacity: 6 },
    { id: "clinic", name: "Clinic", village: "lower", kind: "public", capacity: 2 },
];

// Each resident has one unique initial and a dark ink colour so the cream
// letter on the token always stays readable. Colour is never the only signal:
// every token also carries its initial and name.
export const RESIDENTS = [
    {
        id: "oddny",
        name: "Oddny",
        fullName: "Oddny Hald",
        initial: "O",
        pronoun: "she",
        color: "#173a5e",
        home: "home-oddny",
        village: "upper",
        work: "observatory",
        role: "Keeper of the telescope",
        personality: "Literal rule-keeper. She reads the exact words and checks them like a contract, counting on her fingers.",
        voice: "Clipped and precise. Quotes at most a few words of the rule, never the whole sentence. Never jokes.",
        wishes: [
            { id: "herb-tea", short: "her herb tea", text: "Drink herb tea in the Herb Garden", placeId: "herb-garden" },
            { id: "open-dome", short: "the Observatory dome open", text: "Open the Observatory dome for the first star", placeId: "observatory" },
        ],
        usualDay: ["home-oddny", "observatory", "observatory", "herb-garden", "observatory", "home-oddny"],
    },
    {
        id: "basile",
        name: "Basile",
        fullName: "Basile Roux",
        initial: "B",
        pronoun: "he",
        color: "#8f2d20",
        home: "home-basile",
        village: "lower",
        work: "bakery",
        role: "Baker",
        personality: "Loophole finder. Reads every rule for a side door and winks at the letter of it.",
        voice: "Quick and teasing. Talks about trades, crumbs and what counts as 'technically'.",
        wishes: [
            { id: "school-roll", short: "his roll", text: "Eat a warm roll on the School steps", placeId: "school" },
            { id: "lens-story", short: "the lens story", text: "Hear the big lens story at the Observatory", placeId: "observatory" },
        ],
        usualDay: ["home-basile", "bakery", "bakery", "school", "bakery", "home-basile"],
    },
    {
        id: "lovis",
        name: "Lovis",
        fullName: "Lovis Aebi",
        initial: "L",
        pronoun: "she",
        color: "#1d5947",
        home: "home-lovis",
        village: "upper",
        work: "herb-garden",
        role: "Herbalist",
        personality: "Caretaker. Watches who is tired, cold or alone and rearranges her day around them.",
        voice: "Warm and practical. Asks short questions and mentions tea, blankets and who needs what.",
        wishes: [
            { id: "quiet-room", short: "her visit to the Clinic's quiet room", text: "Look in on the Clinic's quiet room", placeId: "clinic" },
            { id: "seed-names", short: "her reading of seed names", text: "Read seed names to the School", placeId: "school" },
        ],
        usualDay: ["home-lovis", "herb-garden", "herb-garden", "clinic", "herb-garden", "home-lovis"],
    },
    {
        id: "mirela",
        name: "Mirela",
        fullName: "Mirela Voss",
        initial: "M",
        pronoun: "she",
        color: "#5b2b60",
        home: "home-mirela",
        village: "lower",
        work: "clinic",
        role: "Nurse",
        personality: "Anxious rule-follower. Worries that someone is getting away with something and that she will be blamed.",
        voice: "Formal and fretful. Cites fairness, exact counts and what 'the rule says'.",
        wishes: [
            { id: "bakery-coffee", short: "her coffee with Basile", text: "Have coffee with Basile at the Bakery", placeId: "bakery" },
            { id: "measure-children", short: "her measuring of every child", text: "Measure every child at the School", placeId: "school" },
        ],
        usualDay: ["home-mirela", "clinic", "clinic", "bakery", "clinic", "home-mirela"],
    },
    {
        id: "tovald",
        name: "Tovald",
        fullName: "Tovald Ness",
        initial: "T",
        pronoun: "he",
        color: "#6a4800",
        home: "home-tovald",
        village: "upper",
        work: "observatory",
        role: "Lens polisher",
        personality: "Grumbler who still complies. Complains about his knees, the wind and paperwork, then does the thing.",
        voice: "Dry, short, deadpan complaints. Never gushes.",
        wishes: [
            { id: "seeded-roll", short: "his seeded roll", text: "Buy a seeded roll at the Bakery", placeId: "bakery" },
            { id: "herb-nap", short: "his herb nap", text: "Nap among the herbs in the Herb Garden", placeId: "herb-garden" },
        ],
        usualDay: ["home-tovald", "observatory", "observatory", "bakery", "observatory", "home-tovald"],
    },
    {
        id: "sunniva",
        name: "Sunniva",
        fullName: "Sunniva Kvist",
        initial: "S",
        pronoun: "she",
        color: "#2e3f8c",
        home: "home-sunniva",
        village: "lower",
        work: "school",
        role: "Teacher",
        personality: "Bargainer. Treats a rule as an opening offer and tries to swap favours around it.",
        voice: "Brisk and teacherly. Asks 'what if' and offers deals out loud.",
        wishes: [
            { id: "herb-book", short: "her herb book", text: "Borrow a herb book from the Herb Garden", placeId: "herb-garden" },
            { id: "clinic-rest", short: "her rest in the Clinic", text: "Rest her feet in the Clinic", placeId: "clinic" },
        ],
        usualDay: ["home-sunniva", "school", "school", "herb-garden", "school", "home-sunniva"],
    },
    {
        id: "quirin",
        name: "Quirin",
        fullName: "Quirin Bock",
        initial: "Q",
        pronoun: "he",
        color: "#79330f",
        home: "home-quirin",
        village: "upper",
        work: "school",
        role: "School bell and door keeper",
        personality: "Over-eager literalist. Treats a rule as a grand mission and does more of it than anyone asked.",
        voice: "Bright and breathless. Lists what he will do in order and takes himself very seriously.",
        wishes: [
            { id: "ring-bell", short: "his early ring of the School bell", text: "Ring the School bell early", placeId: "school" },
            { id: "first-loaf", short: "his first loaf", text: "Taste the first loaf at the Bakery", placeId: "bakery" },
        ],
        usualDay: ["home-quirin", "school", "school", "bakery", "school", "home-quirin"],
    },
    {
        id: "perpetua",
        name: "Perpetua",
        fullName: "Perpetua Nkemelu",
        initial: "P",
        pronoun: "she",
        color: "#0e5560",
        home: "home-perpetua",
        village: "lower",
        work: "bakery",
        role: "Bakery counter keeper",
        personality: "Flat observer. Keeps the counter, watches everyone and remembers everything.",
        voice: "Terse and unsentimental. Short flat observations and exact numbers. No exclamation marks.",
        wishes: [
            { id: "garden-tea", short: "her herb tea", text: "Sip herb tea in the Herb Garden", placeId: "herb-garden" },
            { id: "small-telescope", short: "her look through the small telescope", text: "Look through the small telescope at the Observatory", placeId: "observatory" },
        ],
        usualDay: ["home-perpetua", "bakery", "bakery", "herb-garden", "bakery", "home-perpetua"],
    },
];

export const EXAMPLE_RULES = [
    "Nobody may carry bread uphill.",
    "Everyone must greet the person they like least.",
    "Nobody may spend two hours in a row in the same place.",
    "Nobody may enter the bakery before noon.",
    "Everyone must spend the 13:00 hour somewhere they do not work.",
    "Whoever rides up must ride down again before supper.",
];

export const LOCATION_BY_ID = Object.freeze(Object.fromEntries(LOCATIONS.map((place) => [place.id, place])));
export const RESIDENT_BY_ID = Object.freeze(Object.fromEntries(RESIDENTS.map((person) => [person.id, person])));

export const RESIDENT_IDS = Object.freeze(RESIDENTS.map((person) => person.id));
export const PUBLIC_LOCATIONS = Object.freeze(LOCATIONS.filter((place) => place.kind === "public"));
export const TOTAL_WISHES = RESIDENTS.reduce((sum, person) => sum + person.wishes.length, 0);
export const MAX_EMPTY_SLOTS = PUBLIC_LOCATIONS.length * SLOTS.length;
