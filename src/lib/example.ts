import type { Check } from './lecture'

/** What "Fill in demo data" puts in the setup form, so anyone can try a class without typing one. */
export const EXAMPLE: { course: string; title: string; room: string; length: number; topics: { name: string; slide: string; question: Required<Check> }[] } = {
  course: 'Biology',
  title: 'Photosynthesis',
  room: 'Lab 2',
  length: 40,
  topics: [
    {
      name: 'What a plant needs',
      slide: 'Light, water and carbon dioxide go in. Glucose and oxygen come out.',
      question: {
        question: 'Where does most of a growing tree’s new dry mass come from?',
        options: ['Minerals in the soil', 'Carbon dioxide in the air', 'Sunlight turned into matter'],
        answer: 1,
        why: ['It needs minerals, but only in small amounts.', 'Its carbon ends up in sugar and wood.', 'Light gives energy, not matter.'],
      },
    },
    {
      name: 'Light reactions',
      slide: 'Light splits water, releases oxygen and stores energy in ATP and NADPH.',
      question: {
        question: 'Which molecule does the oxygen a plant gives off come from?',
        options: ['Water', 'Carbon dioxide', 'Glucose'],
        answer: 0,
        why: ['Light splits water, and the oxygen leaves.', 'Its oxygen ends up in sugar and new water.', 'Glucose is made later.'],
      },
    },
    {
      name: 'Calvin cycle',
      slide: 'ATP and NADPH power the building of sugar from carbon dioxide.',
      question: {
        question: 'A plant is moved into the dark. What happens to its Calvin cycle?',
        options: ['It speeds up', 'It slows down', 'Nothing changes'],
        answer: 1,
        why: ['It has no use for darkness.', 'ATP and NADPH from the light reactions run out.', 'It doesn’t use light directly, but it needs what light makes.'],
      },
    },
    {
      name: 'Limiting factors',
      slide: 'The input in shortest supply sets the speed.',
      question: {
        question: 'It’s warm and bright, and more light no longer helps. What is probably holding the plant back?',
        options: ['Light', 'Oxygen', 'Carbon dioxide'],
        answer: 2,
        why: ['More light made no difference.', 'Oxygen is given off, not used up here.', 'Air holds very little of it.'],
      },
    },
  ],
}
