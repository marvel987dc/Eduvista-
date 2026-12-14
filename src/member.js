import { db } from './db.js'
import { schools } from './catalog.js'
import { preparePhoto,acceptedPhotos } from './photo.js'
import { mapsLink,isPhoto } from './profile-public.js'
import { safeContactEmail,safeLinkedIn } from './student-profile-data.js'
import './member.css'

const el=(tag,props={},...children)=>{const n=Object.assign(document.createElement(tag),props);n.append(...children);return n}
const text=(tag,value,cls='')=>el(tag,{className:cls,textContent:value})
const wrap=(cls,...children)=>el('div',{className:cls},...children)
const link=(label,href,cls='')=>el('a',{href,className:cls,textContent:label})
const button=(label,fn)=>el('button',{type:'button',textContent:label,onclick:fn})
const result=async query=>{const {data,error}=await query;if(error)throw error;return data}
const note=message=>text('p',message,'muted')
const label=(title,control)=>el('label',{className:'member-field'},title,control)

export async function memberEditor(root,user){
  const profile=await result(db.from('profiles').select('*').eq('id',user).single())
  if(!Object.hasOwn(profile,'member_joined_at')){
    root.replaceChildren(note('Apply the member onboarding migration in Supabase to enable public membership and photo uploads.'))
    return
  }
  const existing=await result(db.from('profile_photos').select('*').eq('owner',user).order('slot'))
  const photos=new Map(existing.map(p=>[p.slot,p]))
  const status=text('p','','member-status');status.setAttribute('role','status')
  const steps=['Your basics','Your story','Photos & contact']
  let current=0
  const progress=wrap('member-progress')
  const form=el('form',{className:'member-form'})
  const fields={}
  const field=(name,title,options={})=>{
    const { multiline=false,...props }=options
    const control=el(multiline?'textarea':'input',{name,value:profile[name]||'',...props})
    fields[name]=control
    return label(title,control)
  }
  const institution=el('select',{name:'school',required:true},el('option',{value:''},'Choose your institution'),...schools.map(s=>el('option',{value:s.slug},s.name)))
  institution.value=profile.school||''
  fields.school=institution
  const basic=wrap('member-step stack',text('h2','Tell us who you are'),
    field('name','Display name',{required:true,maxLength:80,autocomplete:'nickname'}),
    label('Institution you attend',institution),note('We will use this institution for your campus updates if you have not chosen one yet.'),
    field('program','Program',{required:true,maxLength:120}),
    wrap('member-two',field('city','City in Canada',{required:true,maxLength:80}),field('origin','Home country',{maxLength:80})),
    field('arrived_on','When did you arrive in Canada?',{type:'date',min:'1900-01-01',max:new Date().toISOString().slice(0,10)}),
    field('bio','Introduce yourself',{multiline:true,maxLength:500,placeholder:'Tell future students a little about yourself.'}))
  const story=wrap('member-step stack',text('h2','Share your journey'),
    field('canada_experience','How was moving to Canada?',{multiline:true,maxLength:1500}),
    field('campus_experience','What has your institution been like?',{multiline:true,maxLength:1500}),
    field('recommendations','What would you tell a new student?',{multiline:true,maxLength:1500}),
    field('favorite_food','Favorite food',{maxLength:200}),
    field('favorite_restaurants','Favorite restaurants (one per line)',{multiline:true,maxLength:500,placeholder:'Restaurant name and neighbourhood'}),
    link('Explore restaurants on Google Maps ↗',mapsLink('Restaurants',profile.city),'text-link'),
    field('favorite_activities','Things you enjoy doing in Canada',{multiline:true,maxLength:500}))
  story.querySelector('a').target='_blank'
  story.querySelector('a').rel='noopener noreferrer'
  fields.city.addEventListener('input',()=>{story.querySelector('a').href=mapsLink('Restaurants',fields.city.value)})
  const slots=wrap('member-photo-grid')
  const uploads=new Map()
  for(let slot=1;slot<=6;slot++){
    const input=el('input',{type:'file',accept:acceptedPhotos,className:'member-file-input',id:'member-file-'+slot})
    input.setAttribute('aria-label',slot===1?'Choose profile photo':'Choose gallery photo '+slot)
    const caption=el('input',{maxLength:120,value:photos.get(slot)?.caption||'',placeholder:'Photo caption (optional)'})
    const image=el('img',{alt:'Photo '+slot,hidden:!photos.has(slot),src:photos.get(slot)?.photo_data||''})
    const empty=el('span',{className:'member-photo-empty',textContent:slot===1?'No profile photo yet':'Add a photo'})
    if(photos.has(slot)) empty.hidden=true
    const preview=wrap('member-photo-preview',empty,image)
    const uploadLabel=el('label',{className:'member-upload-label',htmlFor:'member-file-'+slot})
    uploadLabel.append(el('span',{className:'member-upload-icon',textContent:'+'}),el('span',{className:'member-upload-copy'},el('strong',{textContent:'Choose photo'}),el('small',{textContent:'JPG, PNG, HEIC or other image'})))
    const remove=button('Remove photo',async()=>{
      const saved=photos.has(slot)
      if(saved&&!confirm('Remove this photo from your gallery?'))return
      try{
        if(saved)await result(db.from('profile_photos').delete().eq('owner',user).eq('slot',slot))
        photos.delete(slot);input.value='';caption.value='';image.hidden=true;image.removeAttribute('src');preview.classList.remove('has-photo');empty.hidden=false;status.textContent='Photo removed.'
      }catch{status.textContent='Could not remove photo. Try again.'}
    })
    input.addEventListener('change',async()=>{
      if(!input.files?.[0])return
      try{const data=await preparePhoto(input.files[0]);image.src=data;image.hidden=false;empty.hidden=true;preview.classList.add('has-photo')}
      catch(error){input.value='';status.textContent=error.message}
    })
    uploads.set(slot,{input,caption})
    const card=wrap('member-photo',text('strong',slot===1?'Profile photo':'Gallery photo '+slot),preview,uploadLabel,label('Caption',caption),remove)
    if(photos.has(slot)) preview.classList.add('has-photo')
    slots.append(card)
  }
  const consent=el('input',{type:'checkbox',required:true,checked:Boolean(profile.member_joined_at&&profile.visible)})
  const final=wrap('member-step stack',text('h2','Photos and contact'),note('Add up to six photos. The first photo is used as your profile picture. Photos and profile stories will be visible to visitors once you publish.'),slots,
    field('contact_email','Contact email (optional)',{type:'email',maxLength:254}),
    field('linkedin','LinkedIn profile (optional)',{type:'url',maxLength:300,placeholder:'https://www.linkedin.com/in/your-profile'}),
    note('These links are shown only to signed-in members who can view your profile.'),
    el('label',{className:'member-consent'},consent,'I agree to publish my profile in the student network.'))
  const panels=[basic,story,final]
  const back=button('Back',()=>move(current-1))
  const next=el('button',{type:'submit',textContent:'Continue'})
  const actions=wrap('row member-actions',back,next)
  form.append(...panels,actions)
  function move(step){
    current=step
    panels.forEach((p,i)=>{p.hidden=i!==step; for(const input of p.querySelectorAll('input,textarea,select')) input.disabled=i!==step})
    progress.replaceChildren(...steps.map((name,i)=>text('span',(i+1)+'. '+name,i===step?'current':'')))
    back.hidden=step===0
    next.textContent=step===steps.length-1?(profile.member_joined_at?'Save and publish':'Publish my profile'):'Continue'
    panels[step].querySelector('h2').scrollIntoView({block:'nearest'})
  }
  form.onsubmit=async event=>{
    event.preventDefault()
    if(current<2){move(current+1);return}
    const email=fields.contact_email.value.trim(),linkedin=fields.linkedin.value.trim()
    if(email&&!safeContactEmail(email)){status.textContent='Enter a valid contact email.';return}
    if(linkedin&&!safeLinkedIn(linkedin)){status.textContent='Enter a valid LinkedIn profile URL.';return}
    next.disabled=true;back.disabled=true
    status.textContent='Saving your profile…'
    try{
      for(const [slot,{input,caption}] of uploads){
        const old=photos.get(slot)
        if(input.files?.[0]){
          const photo_data=await preparePhoto(input.files[0])
          const values={photo_data,caption:caption.value.trim()}
          if(old)await result(db.from('profile_photos').update(values).eq('owner',user).eq('slot',slot))
          else await result(db.from('profile_photos').insert({...values,slot}))
          photos.set(slot,{...values,slot});input.value=''
        }else if(old&&old.caption!==caption.value.trim()){
          await result(db.from('profile_photos').update({caption:caption.value.trim()}).eq('owner',user).eq('slot',slot))
        }
      }
      const values=Object.fromEntries(Object.entries(fields).map(([key,input])=>[key,input.value.trim()]))
      values.arrived_on=values.arrived_on||null
      await result(db.from('profiles').update({...values,visible:true,member_joined_at:profile.member_joined_at||new Date().toISOString()}).eq('id',user))
      const preference=await result(db.from('news_preferences').select('school').eq('user_id',user).maybeSingle())
      if(!preference?.school) await result(db.from('news_preferences').upsert({user_id:user,school:values.school},{onConflict:'user_id'}))
      location.href='/member/'
    }catch(error){status.textContent=error.message||'Could not publish. Your uploaded photos remain saved; try again.'}
    finally{next.disabled=false;back.disabled=false}
  }
  root.replaceChildren(progress,status,form)
  move(0)
}

export async function memberDashboard(root,user){
  const p=await result(db.from('profiles').select('*').eq('id',user).single())
  if(!p.member_joined_at){
    root.replaceChildren(wrap('member-welcome stack',text('h2','Ready to become a member?'),note('Create your public student profile to start sharing your journey.'),link('Set up my profile','/join/','primary')))
    return
  }
  const recent=await result(db.from('messages').select('sender,body,created_at').eq('recipient',user).order('created_at',{ascending:false}).limit(30))
  const ids=[...new Set(recent.map(m=>m.sender))]
  const people=ids.length?await result(db.from('profiles').select('id,name').in('id',ids)):[]
  const posts=await result(db.from('community_posts').select('id,title,category,created_at').eq('author',user).order('created_at',{ascending:false}).limit(10))
  const inbox=wrap('stack',text('h2','Recent incoming messages'))
  if(!ids.length)inbox.append(note('No incoming messages yet.'))
  for(const id of ids){
    const sender=people.find(p=>p.id===id),message=recent.find(m=>m.sender===id)
    inbox.append(link((sender?.name||'Student')+' · '+message.body.slice(0,80),'/messages/?to='+encodeURIComponent(id),'member-list-item'))
  }
  inbox.append(link('Open inbox','/messages/','text-link'))
  const blog=wrap('stack',text('h2','My community posts'))
  if(!posts.length)blog.append(note('Share your first story or review.'))
  for(const post of posts)blog.append(link(post.title,'/community/?post='+encodeURIComponent(post.id),'member-list-item'))
  blog.append(link('Write a post','/community/?compose=1','primary'))
  const hero=wrap('member-welcome stack',text('h2','Welcome, '+p.name),note(p.visible?'Your profile is visible in the student network.':'Your profile is currently hidden. Publish again to be listed.'),
    wrap('row',link('View my profile','/student/?id='+encodeURIComponent(user),'primary'),link('Edit profile & photos','/join/','primary secondary'),link('News preferences','/account/','text-link')))
  const updates=wrap('stack',text('h2','Updates from Canada and your campus'),note('Keep up with the institution you follow.'),link('Read updates','/news/','primary'))
  root.replaceChildren(hero,wrap('member-dashboard-grid',wrap('card',inbox),wrap('card',blog),wrap('card',updates)))
}
