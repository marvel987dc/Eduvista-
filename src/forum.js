import { db } from './db.js'
import { schools } from './catalog.js'

const examples = [
  {id:'demo-1',author_name:'Lina (example)',category:'experience',school:'centennial',title:'The first friend I made on campus',body:'During my first week in Toronto, I stayed after class to talk to someone about our assignment. We started meeting to study and ended up visiting the city together.',demo:true},
  {id:'demo-2',author_name:'Theo (example)',category:'review',school:'ubc',title:'Finding my place at UBC',body:'The clubs fair helped me find a group that shared my interests. I wish I had joined a study group much earlier in the semester.',rating:4,demo:true},
  {id:'demo-3',author_name:'Amira (example)',category:'advice',school:'mcgill',title:'Feeling homesick is okay',body:'I made Sunday a day to call family, cook a meal from home and invite a classmate over. Little routines helped Montréal feel familiar.',demo:true}
]
const labels = {experience:'Experience',review:'University review',advice:'Advice',question:'Question'}
const schoolName = slug=>schools.find(s=>s.slug===slug)?.name || 'Canada'
const element = (tag,text='',className='')=>{
  const node=document.createElement(tag)
  node.textContent=text
  node.className=className
  return node
}
const anchor=(label,href)=>Object.assign(element('a',label),{href})
const button=(label,handler,className='secondary')=>{
  const node=element('button',label,className)
  node.type='button'
  node.addEventListener('click',handler)
  return node
}
const checked=async query=>{
  const {data,error}=await query
  if(error) throw error
  return data
}

async function preparePhoto(file){
  if(!file?.size) return null
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>10*1024*1024) throw Error('Choose a JPG, PNG or WebP photo under 10 MB.')
  const bitmap=await createImageBitmap(file)
  try {
    const canvas=document.createElement('canvas')
    const scale=Math.min(1,1200/Math.max(bitmap.width,bitmap.height))
    canvas.width=Math.max(1,Math.round(bitmap.width*scale))
    canvas.height=Math.max(1,Math.round(bitmap.height*scale))
    const ctx=canvas.getContext('2d')
    ctx.fillStyle='white'
    ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(bitmap,0,0,canvas.width,canvas.height)
    for(const quality of [.8,.65,.5,.35]){
      const data=canvas.toDataURL('image/jpeg',quality)
      if(data.length<=350000) return data
    }
    throw Error('Choose a smaller photo.')
  } finally { bitmap.close() }
}

const root=document.querySelector('.forum')
if(root){
  const preview=root.dataset.preview==='true'
  const list=root.querySelector('#forum-list')
  const status=root.querySelector('#forum-status')
  const editor=root.querySelector('#forum-editor')
  const topic=root.querySelector('#forum-topic')
  const school=root.querySelector('#forum-school')
  const search=root.querySelector('#forum-search')
  let user=null
  let posts=[]
  let ready=false
  const announce=text=>status.textContent=text
  const fail=()=>announce('Something went wrong. Please try again.')
  async function remove(table,id,refresh){
    if(!confirm('Delete this item permanently?')) return
    try {
      await checked(db.from(table).delete().eq('id',id))
      await refresh()
    } catch { fail() }
  }
  async function comments(post,area){
    area.replaceChildren(element('p','Loading comments…'))
    try{
      const rows=await checked(db.from('community_comments').select('id,author,author_name,body,created_at').eq('post_id',post.id).order('created_at').limit(100))
      area.replaceChildren()
      if(!rows.length) area.append(element('p','No comments yet. Start the conversation.','muted'))
      for(const row of rows){
        const article=element('div','','forum-comment')
        article.append(element('strong',row.author_name),element('p',row.body))
        if(user?.id===row.author) article.append(button('Delete comment',()=>remove('community_comments',row.id,()=>comments(post,area))))
        area.append(article)
      }
      if(user){
        const form=element('form','','forum-comment-form')
        const textarea=Object.assign(element('textarea'),{required:true,maxLength:1000,placeholder:'Write a supportive reply…'})
        textarea.setAttribute('aria-label','Your comment')
        const submit=Object.assign(element('button','Reply'),{type:'submit'})
        form.append(textarea,submit)
        form.onsubmit=async event=>{
          event.preventDefault()
          if(!textarea.value.trim()) return
          submit.disabled=true
          try {
            await checked(db.from('community_comments').insert({post_id:post.id,body:textarea.value.trim()}))
            await comments(post,area)
          } catch { announce('Could not publish your reply. Set your display name in your account and try again.') }
          finally { submit.disabled=false }
        }
        area.append(form)
      } else area.append(anchor('Sign in to reply','/account/'))
    }catch{area.replaceChildren(element('p','Comments could not load. Close and reopen to retry.'))}
  }
  function card(post){
    const article=element('article','','forum-post')
    const person=element('div','','forum-person')
    const identity=element('div')
    identity.append(element('strong',post.author_name),element('p',post.demo?'Fictional example':new Date(post.created_at).toLocaleDateString(),'forum-meta'))
    person.append(element('span',post.author_name.split(/\s+/).slice(0,2).map(s=>s[0]).join(''),'forum-avatar'),identity)
    article.append(person,element('span',labels[post.category]+' · '+schoolName(post.school),'forum-tag'),element('h3',post.title))
    if(post.rating) article.append(element('p','★'.repeat(post.rating)+'☆'.repeat(5-post.rating)+'  '+post.rating+'/5','forum-rating'))
    article.append(element('p',post.body,'forum-body'))
    if(post.photo_data && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(post.photo_data)){
      const image=Object.assign(element('img','','forum-photo'),{src:post.photo_data,alt:'Photo shared by '+post.author_name,loading:'lazy'})
      article.append(image)
    }
    if(preview){article.append(anchor('Explore discussions →','/community/'));return article}
    if(post.demo){article.append(element('p','Example story to show how the community works.','muted'));return article}
    const actions=element('div','','row')
    const area=element('div','','forum-comments')
    area.hidden=true
    const toggle=button('Comments',()=>{
      area.hidden=!area.hidden
      toggle.setAttribute('aria-expanded',String(!area.hidden))
      if(!area.hidden) comments(post,area)
    })
    toggle.setAttribute('aria-expanded','false')
    actions.append(toggle)
    if(user?.id===post.author) actions.append(button('Delete post',()=>remove('community_posts',post.id,refresh)))
    article.append(actions,area)
    return article
  }
  function draw(){
    const query=(search?.value||'').toLowerCase().trim()
    const all=posts.length?posts:examples
    const filtered=all.filter(p=>(!topic?.value||p.category===topic.value)&&(!school?.value||p.school===school.value)&&(!query||[p.title,p.body,schoolName(p.school),p.author_name].join(' ').toLowerCase().includes(query)))
    list.replaceChildren(...(preview?filtered.slice(0,3):filtered).map(card))
    if(!filtered.length) list.append(element('p','No discussions match. Try another topic or start a new conversation.','muted'))
  }
  async function refresh(){
    if(!db){announce(preview?'Explore these sample stories.':'Example stories · Sign in becomes available when Supabase is connected.');return}
    try{
      const {data,error}=await db.auth.getSession()
      if(error) throw error
      user=data.session?.user || null
      posts=await checked(db.from('community_posts').select('*').order('created_at',{ascending:false}).limit(30))
      ready=true
      announce(posts.length?'': 'No community posts yet. These fictional stories show how the community works.')
      draw()
    }catch{announce('Live discussions could not load. Apply the community migration and refresh.')}
  }
  root.querySelector('#forum-compose')?.addEventListener('click',()=>{
    if(!db||!ready){announce('Connect Supabase and apply the community migration to publish.');return}
    if(!user){location.href='/account/';return}
    editor.hidden=false
    editor.querySelector('input[name=title]').focus()
  })
  root.querySelector('#forum-cancel')?.addEventListener('click',()=>{editor.hidden=true})
  editor?.elements.category.addEventListener('change',()=>{
    const isReview=editor.elements.category.value==='review'
    root.querySelector('#rating-field').hidden=!isReview
    editor.elements.school.required=isReview
  })
  editor?.addEventListener('submit',async event=>{
    event.preventDefault()
    if(!user||!ready)return
    const data=new FormData(editor)
    const submit=editor.querySelector('button[type=submit]')
    submit.disabled=true
    try{
      const photo_data=await preparePhoto(data.get('photo'))
      const category=data.get('category')
      await checked(db.from('community_posts').insert({category,school:data.get('school')||null,title:data.get('title').trim(),body:data.get('body').trim(),rating:category==='review'?Number(data.get('rating')):null,photo_data}))
      editor.reset()
      editor.elements.school.required=false
      root.querySelector('#rating-field').hidden=true
      editor.hidden=true
      await refresh()
    }catch(error){announce(error instanceof Error?error.message:'Could not publish the post. Set a display name in your account and try again.')}
    finally{submit.disabled=false}
  })
  for(const control of [topic,school,search]) control?.addEventListener('input',draw)
  draw()
  refresh()
}
