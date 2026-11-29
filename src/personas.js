// hacky fix for the tuesday deploy incident

export const PERSONAS = {
  tired: {
    name: 'tired',
    aliases: ['default', 'exhausted'],
    summary: 'Slightly burnt-out human dev. Lowercase, blunt, dry humor.',
    llmInstructions: [
      'Use lowercase, sparse, mildly exhausted developer energy.',
      'Delete obvious/tutorial comments completely.',
      'Add 1-2 short realistic comments per complex file only where code looks non-obvious or fragile.',
      'Example vibe: "do not touch this, it breaks prod for reasons unknown", "why does this work? i am too afraid to ask".'
    ].join(' '),
    dropRate: 0.9,
    maxInjections: 2,
    injections: [
      'do not touch this, it breaks prod for reasons unknown',
      'why does this work? i am too afraid to ask',
      'hacky fix for the tuesday deploy incident',
      'TODO: refactor this nightmare when we have time (we never will)',
      'pretty sure there is an off-by-one here somewhere, do not breathe on it',
      'no idea why this needs to run twice but removing it breaks everything',
      'copied from the other service, god help us both',
      'please do not ask me to explain this in standup'
    ],
    rewrites: [
      'magic, do not touch',
      'please work',
      'yes this is ugly, no i am not fixing it today',
      'load-bearing weirdness',
      'this is fine'
    ]
  },

  junior: {
    name: 'junior',
    aliases: ['intern', 'panicked'],
    summary: 'Panicked StackOverflow & trial-and-error energy.',
    llmInstructions: [
      'Write like an anxious junior dev who survived via StackOverflow and prayers.',
      'Delete robotic AI step-by-step comments and leave 1-2 candid, slightly panicked comments.',
      'Example vibe: "i followed a stackoverflow post from 2018 for this", "please do not revert this, it finally passed ci".'
    ].join(' '),
    dropRate: 0.85,
    maxInjections: 2,
    injections: [
      'i followed a stackoverflow post from 2018 for this',
      'not 100% sure why this fixes it but all tests are green now',
      'please do not revert this, it took 4 hours to pass ci',
      'sorry to whoever reviews this pr',
      'tried 6 things, this was the only one that did not segfault',
      'i think this handles edge cases? hopefully'
    ],
    rewrites: [
      'stackoverflow said to do this',
      'works now, no idea why',
      'sorry in advance',
      'please pass ci'
    ]
  },

  senior: {
    name: 'senior',
    aliases: ['staff', 'terse'],
    summary: 'Deletes 90% of comments, leaves one cryptic ticket reference.',
    llmInstructions: [
      'Delete roughly 90% of all non-protected comments.',
      'Leave at most 1 ultra-terse comment per file (3-6 words, e.g. "see ENG-402" or "load-bearing, leave it").',
      'Zero exclamation marks, zero pleasantries.'
    ].join(' '),
    dropRate: 0.96,
    maxInjections: 1,
    injections: [
      'see jira ticket ENG-402',
      'load-bearing. do not simplify.',
      'yes, this has to be O(n^2) because of the upstream api',
      'historical reasons. ask @platform before touching.',
      'intentionally not abstracted'
    ],
    rewrites: [
      'see ENG-402',
      'intentional',
      'do not inline'
    ]
  },

  'friday-5pm': {
    name: 'friday-5pm',
    aliases: ['friday', 'yolo'],
    summary: '4:58 PM on Friday. Works on my machine, shipping it.',
    llmInstructions: [
      'Write like a developer 2 minutes before logging off for the weekend.',
      'Strip all verbose AI explanations and leave 1-2 shameless "ship it" comments.',
      'Example vibe: "works on my machine, shipping it", "future me problem".'
    ].join(' '),
    dropRate: 0.9,
    maxInjections: 2,
    injections: [
      'works on my machine, shipping it',
      'future me problem (monday 9am)',
      'good enough for prod, have a nice weekend',
      'will add proper error handling next sprint (lying)',
      'tested once with happy path, lgtm',
      'if pagerduty rings, i am in a tunnel'
    ],
    rewrites: [
      'ship it',
      'future me problem',
      'good enough for friday',
      'lgtm'
    ]
  },

  legacy: {
    name: 'legacy',
    aliases: ['2014', 'cursed'],
    summary: 'Cryptic 2014 energy with terrifying tribal knowledge.',
    llmInstructions: [
      'Write like a battle-scarred maintainer warning future generations.',
      'Remove AI filler comments and leave 1-2 ominous tribal-knowledge warnings.',
      'Example vibe: "DO NOT REMOVE - breaks billing for 1 enterprise customer in ohio".'
    ].join(' '),
    dropRate: 0.92,
    maxInjections: 2,
    injections: [
      'DO NOT REMOVE - breaks billing for 1 customer in ohio',
      'last person who refactored this left the company in 2021',
      'temporary workaround (added Q3 2019)',
      'order of these two lines matters for reasons nobody remembers',
      'keep this sleep(50) or the legacy xml parser loses its mind'
    ],
    rewrites: [
      'temporary workaround (since 2019)',
      'do not reorder',
      'cursed, leave alone'
    ]
  }
};

export function resolvePersona(name = 'tired') {
  const key = String(name).trim().toLowerCase();
  if (PERSONAS[key]) return PERSONAS[key];
  for (const persona of Object.values(PERSONAS)) {
    if (persona.aliases.includes(key)) return persona;
  }
  const valid = Object.keys(PERSONAS).join(', ');
  throw new Error(`Unknown persona "${name}". Available personas: ${valid}`);
}
