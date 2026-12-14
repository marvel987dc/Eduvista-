export const exampleStudents = [
  {
    id: 'demo-lina', name: 'Lina Morales', school: 'Centennial College', slug: 'centennial',
    program: 'Software Engineering Technology – Artificial Intelligence', city: 'Toronto',
    photo: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=240&h=260&fit=crop&crop=faces',
    bio: 'I moved from Bogotá for the AI program. Between labs, I play guitar and look for quiet study spots near campus.',
    experience: ['In Toronto, I planned my days around the bus ride so winter delays felt less stressful.', 'Building a small image classifier with classmates helped me connect the theory to a project.', 'Travel to campus once before classes start and find the room for your first lab.'],
    topics: ['AI projects', 'Commuting'], example: true
  },
  {
    id: 'demo-theo', name: 'Theo Martin', school: 'University of British Columbia', slug: 'ubc',
    program: 'Computer Science', city: 'Vancouver',
    photo: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=240&h=260&fit=crop&crop=faces',
    bio: 'I study computer science at UBC. On weekends I hike with the outdoors club and cook dinner with my residence friends.',
    experience: ['Sharing meals in residence helped me make friends during my first month in Vancouver.', 'I found my study group by staying after a computer science workshop.', 'Try a club meeting early in the term, while your calendar still has room.'],
    topics: ['Residence', 'Student clubs'], example: true
  },
  {
    id: 'demo-amira', name: 'Amira Laurent', school: 'McGill University', slug: 'mcgill',
    program: 'Computer Science', city: 'Montréal',
    photo: 'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=240&h=260&fit=crop&crop=faces',
    bio: 'I balance programming assignments with sketching around Montréal. I enjoy helping new students practise conversational French.',
    experience: ['I kept a pocket notebook of French phrases I heard while shopping in Montréal.', 'I liked trading code reviews with classmates and sketching between lectures.', 'Bring one specific question to office hours. A short conversation can unblock a whole assignment.'],
    topics: ['Campus life', 'French'], example: true
  },
  {
    id: 'demo-aaron', name: 'Aaron Park', school: 'University of Waterloo', slug: 'waterloo',
    program: 'Software Engineering', city: 'Waterloo',
    photo: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=240&h=260&fit=crop&crop=faces',
    bio: 'I build small web apps with classmates and play intramural volleyball. Ask me about getting ready for a first co-op search.',
    experience: ['My volleyball team helped me build a routine outside class in Waterloo.', 'Team projects gave me concrete examples to discuss when preparing for interviews.', 'Write down what you contributed to each project while the details are still fresh.'],
    topics: ['Co-op', 'Software projects'], example: true
  }
]
const normalize = value => String(value || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const commonWords = new Set(['in', 'the', 'of', 'at', 'and', 'university', 'college'])
export function rankStudents(students, query) {
  const phrase = normalize(query).trim()
  const words = phrase.split(/[^\p{L}\p{N}]+/u).filter(Boolean)
  const meaningful = words.filter(word => !commonWords.has(word))
  const terms = meaningful.length ? meaningful : words
  return students.map(student => {
    if (!terms.length) return { student, score: 1 }
    const academic = normalize([student.school, student.slug, student.program, student.city].join(' '))
    const personal = normalize([student.name, student.bio, ...student.topics].join(' '))
    const matches = terms.map(term => academic.includes(term) ? 4 : personal.includes(term) ? 1 : 0)
    const score = matches.some(Boolean)
      ? matches.reduce((total, points) => total + points, 0) + (matches.every(Boolean) ? 12 : 0) + (academic.includes(phrase) ? 4 : 0)
      : 0
    return { student, score }
  }).filter(row => row.score).sort((a, b) => b.score - a.score || Number(a.student.example) - Number(b.student.example))
    .map(row => row.student)
}
