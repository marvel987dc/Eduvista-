export const schools = [
  ['centennial','Centennial College','Toronto','Ontario','Software Engineering Technology – Artificial Intelligence','Fast-track · Online','https://www.centennialcollege.ca/programs-courses/full-time?campus=1016'],
  ['ubc','University of British Columbia','Vancouver','British Columbia','Computer Science','Bachelor of Science','https://you.ubc.ca/programs/computer-science-vancouver-bsc/'],
  ['waterloo','University of Waterloo','Waterloo','Ontario','Software Engineering','Bachelor of Software Engineering','https://uwaterloo.ca/future-students/programs/software-engineering'],
  ['mcgill','McGill University','Montréal','Quebec','Computer Science','Bachelor of Arts and Science','https://www.mcgill.ca/undergraduate-admissions/program/computer-science-bachelor-arts-and-science']
].map(([slug,name,city,province,program,degree,url])=>({slug,name,city,province,program,degree,url}))

export const guides = [
  ['Housing','Compare residence and off-campus rentals. Ask what the rent includes and check travel time to your campus before signing.', 'https://www.educanada.ca/study-plan-etudes/before-avant/housing-logement.aspx?lang=eng'],
  ['Budgeting','Start with tuition and fees. Add monthly rent, groceries, transit, phone and insurance. Set aside money for arrival costs.', 'https://www.educanada.ca/live-work-vivre-travailler/prepare-budget-preparer.aspx?lang=eng'],
  ['Study permits','Use the federal study portal to check eligibility, documents and application steps for your circumstances.', 'https://www.canada.ca/en/immigration-refugees-citizenship/services/study-canada.html']
]
export const news = [
  ['International student cap · 2027','Read the federal notice on allocations by province and territory. For your application, check directly with the institution.', 'https://www.canada.ca/en/immigration-refugees-citizenship/news/notices/2027-provincial-territorial-allocations-international-student-cap.html']
]
export const sources = [...guides,...news,...schools.map(s=>[s.name, s.program+' · '+s.degree+' in '+s.city+', '+s.province+'. Check the official catalogue for availability.',s.url])]
const normalize = s => s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
export function matches(s,query,province) {
  const index = normalize(Object.values(s).join(' ') + (s.slug === 'centennial' ? ' AI' : ''))
  return (!province || s.province===province) && normalize(query).trim().split(/\s+/).every(word=>index.includes(word))
}
