// Fictional examples only. No real contact details are fabricated.
export const demoDetails = {
  'demo-lina': {
    origin:'Colombia',time:'2 years in Canada',restaurants:'A Colombian bakery in Toronto • Ramen near campus • Weekend coffee shops',
    activities:'Playing guitar, visiting the Toronto Islands and exploring the libraries.',
    review:{rating:4,title:'Learning through projects',body:'The hands-on labs helped me find classmates with similar interests. Plan extra time for group assignments.'}
  },
  'demo-theo': {
    origin:'France',time:'1 year in Canada',restaurants:'Campus cafés • Dumplings in Vancouver • A neighbourhood sushi spot',
    activities:'Hiking, cooking with friends and joining outdoor clubs.',
    review:{rating:5,title:'Clubs made campus feel smaller',body:'Residence and the clubs fair were great ways to meet people. I would recommend joining a club early.'}
  },
  'demo-amira': {
    origin:'Morocco',time:'18 months in Canada',restaurants:'Montréal bakeries • A neighbourhood poutine spot • Mint tea cafés',
    activities:'Sketching, practising French and exploring neighbourhood markets.',
    review:{rating:4,title:'A city with so much to explore',body:'I love combining my classes with time around the city. Office hours and study groups helped me settle in.'}
  },
  'demo-aaron': {
    origin:'South Korea',time:'3 years in Canada',restaurants:'Korean comfort food • Campus coffee shops • Pizza with classmates',
    activities:'Volleyball, building apps and relaxed weekend walks.',
    review:{rating:4,title:'Learning with a team',body:'Team projects and co-op preparation challenged me to communicate well. Ask classmates to practise interviews together.'}
  }
}
export function timeInCanada(value, now=new Date()){
  if(!value) return ''
  const arrived=new Date(value+'T00:00:00Z')
  if(Number.isNaN(arrived.getTime())||arrived>now)return ''
  let months=(now.getUTCFullYear()-arrived.getUTCFullYear())*12+now.getUTCMonth()-arrived.getUTCMonth()
  if(now.getUTCDate()<arrived.getUTCDate()) months--
  if(months<1) return 'Less than a month in Canada'
  const years=Math.floor(months/12), rest=months%12
  const parts=[]
  if(years) parts.push(years+' year'+(years===1?'':'s'))
  if(rest) parts.push(rest+' month'+(rest===1?'':'s'))
  return parts.join(', ')+' in Canada'
}
export function safeLinkedIn(value){
  return typeof value==='string' && /^https:\/\/(www\.)?linkedin\.com\/in\/[A-Za-z0-9_%.-]+\/?$/.test(value) ? value : ''
}
export function safeContactEmail(value){
  return typeof value==='string' && /^[A-Za-z0-9._+%-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(value)?value:''
}
