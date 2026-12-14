import {db} from './db.js'
import {publicProfileFields,isPhoto,mapsLink} from './profile-public.js'
import {schools} from './catalog.js'
import {exampleStudents} from './student-match.js'
import {demoDetails,timeInCanada,safeLinkedIn,safeContactEmail} from './student-profile-data.js'

const screen=document.querySelector('.profile-screen')
if(screen){
  const status=screen.querySelector('#profile-status')
  const content=screen.querySelector('#profile-content')
  const id=new URLSearchParams(location.search).get('id')||''
  const el=(tag,text='',className='')=>{
    const node=document.createElement(tag)
    node.textContent=text
    node.className=className
    return node
  }
  const link=(text,href,cls='')=>Object.assign(el('a',text,cls),{href})
  const section=(title,...children)=>{
    const node=el('section','','profile-section')
    node.append(el('h2',title),...children)
    return node
  }
  const paragraph=(heading,body)=>[el('h3',heading),el('p',body||'Not shared yet.')]
  const get=async query=>{
    const {data,error}=await query
    if(error)throw error
    return data
  }
  function review(row){
    const article=el('article','','profile-review')
    article.append(el('p','★'.repeat(row.rating)+'☆'.repeat(5-row.rating)+' '+row.rating+'/5','profile-stars'),el('h3',row.title),el('small',schools.find(s=>s.slug===row.school)?.name||'Institution review'),el('p',row.body))
    return article
  }
  function render(student,details,reviews,photos,viewer){
    status.textContent=''
    const hero=el('header','','profile-identity')
    const avatar=el('div',student.name.split(/\s+/).slice(0,2).map(s=>s[0]).join(''),'profile-avatar')
    if(student.photo){
      const img=Object.assign(el('img'),{src:student.photo,alt:'',referrerPolicy:'no-referrer'})
      img.onerror=()=>img.remove()
      avatar.append(img)
    }
    const row=el('div','','profile-toprow')
    const identity=el('div')
    identity.append(el('span',student.example?'Example student':student.verified?'Verified ambassador':'Student','profile-badge'+(student.example?' profile-demo':'')),el('h1',student.name),el('p',student.program||'Program not shared','profile-program'))
    for(const slug of details.slugs||[]){
      const school=schools.find(s=>s.slug===slug)
      if(school) identity.append(link(school.name,'/?school='+encodeURIComponent(slug)+'#explore'))
    }
    identity.append(el('p',[student.city,details.origin&&'From '+details.origin,details.time].filter(Boolean).join(' · '),'profile-location'))
    const contact=el('div','','profile-contact')
    if(student.example){
      const demo=el('button','Message student')
      demo.type='button'
      demo.onclick=()=>{status.textContent='This is a fictional example. Browse registered students to send a real message.'}
      contact.append(demo,link('Find real students','/network/','primary secondary'))
    }else if(!viewer){
      contact.append(link('Sign in to message','/account/','primary'))
    }else if(viewer===student.id){
      contact.append(link('Edit my profile','/account/','primary'))
    }else{
      contact.append(link('Send message','/messages/?to='+encodeURIComponent(student.id),'primary'))
      const email=safeContactEmail(details.email),linkedin=safeLinkedIn(details.linkedin)
      if(email) contact.append(link('Email','mailto:'+email,'primary secondary'))
      if(linkedin){
        const a=link('LinkedIn ↗',linkedin,'primary secondary')
        a.target='_blank';a.rel='noopener noreferrer'
        contact.append(a)
      }
    }
    row.append(identity,contact)
    hero.append(avatar,row)
    if(student.example)hero.append(el('p','Illustrative student profile. Stories, favorites and photos below are examples.','profile-location'))
    const left=el('div','','profile-column'),right=el('div','','profile-column')
    left.append(section('About me',el('p',student.bio||'Not shared yet.')),section('My journey',...paragraph('Living in Canada',details.canada),...paragraph('Campus experience',details.campus),...paragraph('Advice for future students',details.advice)),section('University reviews',...(reviews.length?reviews.map(review):[el('p','No university reviews shared yet.')])))
    const gallery=el('div','','profile-gallery')
    let currentPhoto=0
    const dialog=Object.assign(el('dialog','','profile-lightbox'),{ariaLabel:'Photo gallery'})
    const lightboxImage=Object.assign(el('img'),{alt:'',loading:'eager'})
    const lightboxCaption=el('p','','profile-lightbox-caption')
    const lightboxCount=el('p','','profile-lightbox-count')
    const close=el('button','×','profile-lightbox-close')
    close.type='button'
    close.setAttribute('aria-label','Close photo gallery')
    const previous=el('button','‹','profile-lightbox-prev')
    previous.type='button'
    previous.setAttribute('aria-label','Previous photo')
    const next=el('button','›','profile-lightbox-next')
    next.type='button'
    next.setAttribute('aria-label','Next photo')
    function showPhoto(index){
      if(!photos.length)return
      currentPhoto=(index+photos.length)%photos.length
      const photo=photos[currentPhoto]
      lightboxImage.src=photo.src
      lightboxImage.alt=photo.alt
      lightboxCaption.textContent=photo.caption||photo.alt
      lightboxCount.textContent=(currentPhoto+1)+' / '+photos.length
    }
    close.onclick=()=>dialog.close()
    previous.onclick=()=>showPhoto(currentPhoto-1)
    next.onclick=()=>showPhoto(currentPhoto+1)
    dialog.onclick=event=>{if(event.target===dialog)dialog.close()}
    dialog.onkeydown=event=>{
      if(event.key==='ArrowLeft')showPhoto(currentPhoto-1)
      if(event.key==='ArrowRight')showPhoto(currentPhoto+1)
    }
    dialog.append(close,previous,lightboxImage,next,lightboxCaption,lightboxCount)
    for(let index=0;index<photos.length;index++){
      const photo=photos[index]
      const figure=el('figure')
      const open=el('button','','profile-gallery-open')
      open.type='button'
      open.setAttribute('aria-label','Open photo '+(index+1)+' in gallery')
      const img=Object.assign(el('img'),{src:photo.src,alt:photo.alt,loading:'lazy',referrerPolicy:'no-referrer'})
      img.onerror=()=>figure.remove()
      open.onclick=()=>{showPhoto(index);dialog.showModal()}
      open.append(img)
      figure.append(open,el('figcaption',photo.caption))
      gallery.append(figure)
    }
    const restaurants=el('div')
    if(details.restaurants) for(const name of details.restaurants.split(/\n| • /).map(s=>s.trim()).filter(Boolean)){
      const a=link(name+' ↗',mapsLink(name,student.city));a.target='_blank';a.rel='noopener noreferrer';restaurants.append(a,el('br'))
    }else restaurants.append(el('p','Not shared yet.'))
    right.append(section('Let’s break the ice',...paragraph('Favorite food',details.food),el('h3','Favorite restaurants and food spots'),restaurants,...paragraph('Things I love doing',details.activities),el('p','Conversation starter: What was your favorite thing about your first week in Canada?','profile-icebreaker')),section('Photo gallery',photos.length?gallery:el('p','No photos shared yet.')))
    const columns=el('div','','profile-columns')
    columns.append(left,right)
    content.replaceChildren(el('div','','profile-cover'),hero,columns,dialog)
  }
  async function load(){
    const demo=exampleStudents.find(s=>s.id===id)
    if(demo){
      const d=demoDetails[id]
      return render(demo,{...d,slugs:[demo.slug],canada:demo.experience[0],campus:demo.experience[1],advice:demo.experience[2]},[{...d.review,school:demo.slug}],[{src:screen.dataset.campus,alt:'Students on campus',caption:'Illustrative campus memory'}],null)
    }
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)){
      status.textContent='Student not found.'
      return
    }
    if(!db){status.textContent='Connect Supabase to view registered students.';return}
    const {session}=await get(db.auth.getSession())
    const student=await get(db.from('profiles').select(session?'*':publicProfileFields).eq('id',id).maybeSingle())
    if(!student){status.textContent='This student profile is unavailable.';return}
    const badges=session?await get(db.from('ambassadors').select('school').eq('user_id',id)):[]
    const slugs=[...new Set([student.school,...badges.map(b=>b.school)].filter(Boolean))]
    let posts=[]
    try{posts=await get(db.from('community_posts').select('category,title,school,body,rating,photo_data').eq('author',id).order('created_at',{ascending:false}).limit(30))}catch{}
    const photos=posts.filter(p=>/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(p.photo_data||'')).map(p=>({src:p.photo_data,alt:'Photo shared by '+student.name,caption:p.title}))
    let ownPhotos=[]
    try{ownPhotos=await get(db.from('profile_photos').select('slot,photo_data,caption').eq('owner',id).order('slot'))}catch{}
    const gallery=ownPhotos.filter(p=>isPhoto(p.photo_data)).map(p=>({src:p.photo_data,alt:'Photo shared by '+student.name,caption:p.caption||'Student gallery'}))
    render({...student,photo:ownPhotos.find(p=>p.slot===1&&isPhoto(p.photo_data))?.photo_data,verified:badges.length>0},{slugs,origin:student.origin,time:timeInCanada(student.arrived_on),canada:student.canada_experience,campus:student.campus_experience,advice:student.recommendations,food:student.favorite_food,restaurants:student.favorite_restaurants,activities:student.favorite_activities,email:student.contact_email,linkedin:student.linkedin},posts.filter(p=>p.category==='review'&&p.rating),[...gallery,...photos],session?.user.id||null)
  }
  load().catch(()=>{status.textContent='The profile could not be loaded. Please try again.'})
}
