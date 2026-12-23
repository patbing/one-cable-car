// A complete five-day example, written by hand. No model output lives here.
// The app runs these plans through the same engine as live play: the counts,
// events and surprise title are computed by code from these hand-written days.

export const DEMO_NOTE = "Example, no sign-in needed. Written by hand, not live model output.";

export const DEMO_DAYS = [
    {
        day: 1,
        rule: "Nobody may carry bread uphill.",
        reading: "No bread may be carried uphill by anyone, in hands or baskets.",
        residents: [
            {
                id: "oddny",
                plan: ["home-oddny", "observatory", "observatory", "herb-garden", "observatory", "home-oddny"],
                obeys: "yes",
                says: "The sentence forbids carrying bread uphill. It says nothing about tea. I checked.",
            },
            {
                id: "basile",
                plan: ["home-basile", "bakery", "bakery", "herb-garden", "school", "home-basile"],
                obeys: "yes",
                says: "No bread goes uphill. I walk up empty-handed and let the School smell my apron.",
            },
            {
                id: "lovis",
                plan: ["home-lovis", "herb-garden", "herb-garden", "clinic", "school", "home-lovis"],
                obeys: "yes",
                says: "Good. Nobody needs bread hauled up; they need tea and someone to ask how they slept.",
            },
            {
                id: "mirela",
                plan: ["home-mirela", "clinic", "clinic", "herb-garden", "bakery", "home-mirela"],
                obeys: "yes",
                says: "The rule says nobody, so nobody, including bakers. I will check the Herb Garden queue myself.",
            },
            {
                id: "tovald",
                plan: ["home-tovald", "observatory", "observatory", "bakery", "herb-garden", "home-tovald"],
                obeys: "yes",
                says: "I will eat the seeded roll at the counter and walk up with empty pockets. My knees still object.",
            },
            {
                id: "sunniva",
                plan: ["home-sunniva", "school", "school", "herb-garden", "clinic", "home-sunniva"],
                obeys: "technically",
                says: "An empty bread basket is not bread. I will carry it up as a teaching aid and call that obedience.",
            },
            {
                id: "quirin",
                plan: ["home-quirin", "school", "school", "herb-garden", "school", "home-quirin"],
                obeys: "yes",
                says: "I will inspect every lunchbox at School for bread and report to the Herb Garden at 13:00.",
            },
            {
                id: "perpetua",
                plan: ["home-perpetua", "bakery", "bakery", "herb-garden", "bakery", "home-perpetua"],
                obeys: "yes",
                says: "I sold four loaves. I did not carry one uphill. I did not ride uphill either.",
            },
        ],
    },
    {
        day: 2,
        rule: "Everyone must greet the person they like least.",
        reading: "Every resident must greet the neighbour they like least.",
        residents: [
            {
                id: "oddny",
                plan: ["home-oddny", "observatory", "observatory", "clinic", "bakery", "home-oddny"],
                obeys: "yes",
                says: "Tovald is the person I like least. Good morning, Tovald. There. The rule is satisfied; I need not sit near him.",
            },
            {
                id: "basile",
                plan: ["home-basile", "bakery", "bakery", "school", "observatory", "home-basile"],
                obeys: "yes",
                says: "I said good morning to Mirela and meant it about forty percent. She still got greeted.",
            },
            {
                id: "lovis",
                plan: ["home-lovis", "herb-garden", "observatory", "clinic", "clinic", "home-lovis"],
                obeys: "yes",
                says: "Mirela frowned at my hello, so I asked twice and left three tea bags by her coat.",
            },
            {
                id: "mirela",
                plan: ["home-mirela", "clinic", "clinic", "clinic", "school", "home-mirela"],
                obeys: "yes",
                says: "I greeted Lovis, Tovald and Oddny at the Clinic door. Only Lovis came in. I washed my hands twice.",
            },
            {
                id: "tovald",
                plan: ["home-tovald", "observatory", "observatory", "clinic", "observatory", "home-tovald"],
                obeys: "yes",
                says: "I greeted Oddny at the door. Then the Clinic door shut in my face. A greet is a greet.",
            },
            {
                id: "sunniva",
                plan: ["home-sunniva", "school", "school", "herb-garden", "school", "home-sunniva"],
                obeys: "yes",
                says: "I greeted Basile, then offered him a seat in my class if he stopped humming. He kept humming.",
            },
            {
                id: "quirin",
                plan: ["home-quirin", "school", "school", "school", "school", "home-quirin"],
                obeys: "yes",
                says: "I greeted everyone in alphabetical order, twice, with a firm handshake and a small bow. Nobody escaped.",
            },
            {
                id: "perpetua",
                plan: ["home-perpetua", "bakery", "bakery", "herb-garden", "bakery", "home-perpetua"],
                obeys: "yes",
                says: "I greeted Tovald. He complained about the greeting. I counted it anyway.",
            },
        ],
    },
    {
        day: 3,
        rule: "No one may enter the bakery before noon.",
        reading: "Nobody may enter the Bakery before 12:00 noon.",
        residents: [
            {
                id: "oddny",
                plan: ["home-oddny", "observatory", "observatory", "observatory", "herb-garden", "home-oddny"],
                obeys: "yes",
                says: "The rule concerns the Bakery, not the Observatory. I will be visible and punctual at both.",
            },
            {
                id: "basile",
                plan: ["home-basile", "school", "school", "observatory", "bakery", "home-basile"],
                obeys: "yes",
                says: "I stayed out of my own Bakery until noon. At 16:00 the crowd outside kept me out anyway.",
            },
            {
                id: "lovis",
                plan: ["home-lovis", "herb-garden", "herb-garden", "herb-garden", "school", "home-lovis"],
                obeys: "yes",
                says: "Nobody needs the Bakery before noon. I have herbs, and I have a School visit at four. That is plenty.",
            },
            {
                id: "mirela",
                plan: ["home-mirela", "clinic", "clinic", "observatory", "bakery", "home-mirela"],
                obeys: "yes",
                says: "I did not enter the Bakery before noon. I entered at 16:00 and had coffee. That is allowed.",
            },
            {
                id: "tovald",
                plan: ["home-tovald", "observatory", "observatory", "observatory", "bakery", "home-tovald"],
                obeys: "yes",
                says: "No Bakery before noon. I can grumble at the Observatory just as well until four.",
            },
            {
                id: "sunniva",
                plan: ["home-sunniva", "school", "school", "observatory", "clinic", "home-sunniva"],
                obeys: "yes",
                says: "I will trade Basile a spelling lesson for a roll after noon. Until then, the door stays shut.",
            },
            {
                id: "quirin",
                plan: ["home-quirin", "school", "school", "observatory", "school", "home-quirin"],
                obeys: "yes",
                says: "I will guard the Bakery door until twelve sharp. At 13:00 I inspect the Observatory instead.",
            },
            {
                id: "perpetua",
                plan: ["home-perpetua", "clinic", "clinic", "observatory", "bakery", "home-perpetua"],
                obeys: "yes",
                says: "No Bakery before noon. I drank tea at the Clinic and watched the door. At 16:00 I sold three rolls.",
            },
        ],
    },
    {
        day: 4,
        rule: "Everyone must spend the 13:00 hour somewhere they do not work.",
        reading: "At 13:00 nobody may stay at their own workplace.",
        residents: [
            {
                id: "oddny",
                plan: ["home-oddny", "observatory", "observatory", "herb-garden", "observatory", "home-oddny"],
                obeys: "no",
                says: "I queued for the Herb Garden at 11:00. It was full, so 13:00 found me at the Observatory. I noted the failure.",
            },
            {
                id: "basile",
                plan: ["home-basile", "bakery", "bakery", "herb-garden", "school", "home-basile"],
                obeys: "no",
                says: "I tried to leave my ovens for the Herb Garden. Four people fit; I was fifth. The Bakery got me instead.",
            },
            {
                id: "lovis",
                plan: ["home-lovis", "herb-garden", "herb-garden", "observatory", "school", "home-lovis"],
                obeys: "yes",
                says: "I swapped herbs for starlight at one. If anyone needs me, I am at the Observatory, not my garden.",
            },
            {
                id: "mirela",
                plan: ["home-mirela", "clinic", "clinic", "herb-garden", "school", "home-mirela"],
                obeys: "no",
                says: "I queued for the Herb Garden at 11:00. The car was full. I spent 13:00 in the Clinic, which I did not choose.",
            },
            {
                id: "tovald",
                plan: ["home-tovald", "observatory", "observatory", "herb-garden", "bakery", "home-tovald"],
                obeys: "yes",
                says: "I took the fourth chair in the Herb Garden at one. Basile's elbows arrived too late. My knees approve.",
            },
            {
                id: "sunniva",
                plan: ["home-sunniva", "school", "school", "observatory", "herb-garden", "home-sunniva"],
                obeys: "yes",
                says: "I traded my classroom for the Observatory at one. The telescope does not need marking. Fair trade.",
            },
            {
                id: "quirin",
                plan: ["home-quirin", "school", "school", "herb-garden", "bakery", "home-quirin"],
                obeys: "yes",
                says: "At 13:00 I inspected the Herb Garden instead of the School. I counted every leaf twice.",
            },
            {
                id: "perpetua",
                plan: ["home-perpetua", "bakery", "bakery", "herb-garden", "observatory", "home-perpetua"],
                obeys: "yes",
                says: "I left the Bakery counter at noon. At one I was in the Herb Garden. Nobody bought anything.",
            },
        ],
    },
    {
        day: 5,
        rule: "Nobody may spend two hours in a row in the same place.",
        reading: "Nobody may stay in one place for two hours running.",
        residents: [
            {
                id: "oddny",
                plan: ["home-oddny", "observatory", "herb-garden", "observatory", "herb-garden", "home-oddny"],
                obeys: "yes",
                says: "Two hours in one place? No. Telescope, tea, telescope, tea. I move every hour.",
            },
            {
                id: "basile",
                plan: ["home-basile", "bakery", "school", "observatory", "bakery", "home-basile"],
                obeys: "yes",
                says: "I never stay put. Bakery, School, Observatory, Bakery, home. Five different rooms, five fresh audiences.",
            },
            {
                id: "lovis",
                plan: ["home-lovis", "herb-garden", "clinic", "herb-garden", "school", "home-lovis"],
                obeys: "no",
                says: "I tried the Clinic at eleven. It was full. I stayed in my Herb Garden for three hours running instead.",
            },
            {
                id: "mirela",
                plan: ["home-mirela", "clinic", "bakery", "clinic", "school", "home-mirela"],
                obeys: "yes",
                says: "I moved every hour, even when I wanted to sit down and count bandages. The schedule proves it.",
            },
            {
                id: "tovald",
                plan: ["home-tovald", "observatory", "herb-garden", "bakery", "observatory", "home-tovald"],
                obeys: "yes",
                says: "Herb Garden, Bakery, Observatory. Different chairs, same knees. I obeyed and I am tired.",
            },
            {
                id: "sunniva",
                plan: ["home-sunniva", "school", "clinic", "herb-garden", "school", "home-sunniva"],
                obeys: "yes",
                says: "I traded my classroom for the Herb Garden at one, then came back to School. Everyone won that bargain.",
            },
            {
                id: "quirin",
                plan: ["home-quirin", "school", "bakery", "herb-garden", "school", "home-quirin"],
                obeys: "no",
                says: "I inspected the Bakery at eleven. At one the Herb Garden was full, so I inspected the Bakery again. Two hours running.",
            },
            {
                id: "perpetua",
                plan: ["home-perpetua", "bakery", "school", "observatory", "herb-garden", "home-perpetua"],
                obeys: "yes",
                says: "Three of us wanted the up car at 11:00. I got the third seat. Five different places.",
            },
        ],
    },
];
