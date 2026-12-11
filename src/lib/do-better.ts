/**
 * Do Better Comedy guidelines data.
 *
 * Source: https://docs.google.com/document/d/1IDlhghImBjulYe5F8cSWRHYXM-d8JHrES3xsJ1Ajy6A
 * Fetched: 2026-12-11
 *
 * We reproduce only the four section headings and their bullet points,
 * verbatim. The first-person intro and closing paragraphs are excluded
 * per the originator's directive: Stagebase is not Do Better Comedy,
 * so none of their "we" copy is included.
 */

export const DO_BETTER_SOURCE_URL =
  'https://docs.google.com/document/d/1IDlhghImBjulYe5F8cSWRHYXM-d8JHrES3xsJ1Ajy6A'

export const DO_BETTER_SOURCE_LABEL = 'Do Better Comedy, Performer Guidelines'

export const DO_BETTER_FETCH_DATE = '2026-12-11'

export const DO_BETTER_INTRO =
  'Do Better Comedy is a comedy group focused on making shows where ' +
  'marginalized groups and survivors of trauma aren’t the punchline. ' +
  'Its shows are anti-racist, anti-misogynist, LGBTQIA+ friendly and ' +
  'respectful. Do Better guidelines don’t require performers to be ' +
  'clean, but they must follow the guidelines below.'

export interface DoBetterSection {
  heading: string
  bullets: string[]
}

export const DO_BETTER_SECTIONS: DoBetterSection[] = [
  {
    heading: 'Anti-Racist',
    bullets: [
      'Do not joke about racial stereotypes, make racial dick jokes, or use racial slurs you don’t identify with.',
      'Use discretion with accents, best to stick with your own background. No generic/racist accents.',
      'White people hold the most power in society & are generally safe to joke about if it doesn’t punch down.',
    ],
  },
  {
    heading: 'Anti-Misogynist',
    bullets: [
      'Do not joke about sexual assault, rape, abortion, miscarriage, roofies, etc unless it’s about your experience.',
      'Do not perpetuate misogynist stereotypes, label women as whores, shame strippers/sexworkers, slut shame, etc.',
      'Cis men hold the most power in society & are generally safe to joke about if it doesn’t punch down.',
    ],
  },
  {
    heading: 'LGBTQIA+ Friendly',
    bullets: [
      'No homophobic/transphobic jokes. No jokes about the LGBTQIA+ alphabet.',
      'Do not assume the gender of anyone in attendance.',
      'Do not joke about being gay if you are not gay. No “I’m not gay but…” jokes. Do not joke about how people think you’re gay or trans if you are not. If LGBTQIA+ is not how you openly identify, don’t joke about it.',
      'Do not joke about marginalized genders you don’t identify as. If you are cisgender you cannot joke about other genders.',
      'No pronoun jokes if you are cisgender. No “I identify as…” jokes if you are not trans/nonbinary/etc.',
      'Do not joke about transitioning, trans people or trans genitalia if you are not trans. Do not set up a joke saying you identify as trans then flip it to be about something else.',
    ],
  },
  {
    heading: 'Respectful Comedy',
    bullets: [
      'No punching down. Punching down is making jokes at the expense of a person/group with less social, economic or political power relative to oneself. If it’s your lived experience you can joke about it. If you don’t identify with a marginalized group or specific trauma don’t joke about it.',
      'Do not joke about people experiencing homelessness/drug addiction unless it’s about your experience with homelessness/drug addiction. No houseless/addict shaming. No “tweeker/crackhead” jokes.',
      'Do not joke about any type of abuse, pedophilia, HIV/AIDS, cancer, etc unless it’s about your experience. You must be specific to your experience.',
      'Do not joke about people with disabilities, autism, down syndrome, little people, people of short stature, etc unless it’s how you openly identify & it’s about your experience.',
      'Do not joke about the holocaust, slavery, etc unless it is your ancestry. No racist/anti-Semitic jokes.',
      'Do not use slurs or derogatory/outdated terms you don’t identify as.',
      'Do not body shame/no fat jokes unless it’s how you identify & it’s about your experience.',
      'Be respectful to the audience. Avoid crowd work. Absolutely no aggressive/harassing crowd work. Let them enjoy the show without being made fun of. If you are being heckled please respond respectfully.',
      'Do not roast the venue or other comics. Do not knock over the stool/mic stand or mic drop. Do not be destructive with equipment or anything at the venue.',
    ],
  },
]
