import { db } from './db.js'
import { preparePhoto } from './photo.js'
import { schools } from './catalog.js'

const examples = [
  {id:'demo-1',author_name:'Lina (example)',category:'experience',school:'centennial',title:'The first friend I made on campus',body:'During my first week in Toronto, I stayed after class to talk to someone about our assignment. We started meeting to study and ended up visiting the city together.',demo:true},
  {id:'demo-2',author_name:'Theo (example)',category:'review',school:'ubc',title:'Finding my place at UBC',body:'The clubs fair helped me find a group that shared my interests. I wish I had joined a study group much earlier in the semester.',rating:4,demo:true},
  {id:'demo-3',author_name:'Amira (example)',category:'advice',school:'mcgill',title:'Feeling homesick is okay',body:'I made Sunday a day to call family, cook a meal from home and invite a classmate over. Little routines helped Montréal feel familiar.',demo:true}
]
const starterGroups = [
  {slug:'tennis',name:'Tennis & Racquet Sports',description:'Find a hitting partner, share court tips and talk about racquet sports on and off campus.',icon:'🎾'},
  {slug:'basketball',name:'Basketball',description:'Meet fellow players and fans, find a pickup game and share your love of basketball.',icon:'🏀'},
  {slug:'reading',name:'Reading Circle',description:'Swap book recommendations, find your next read and make space for thoughtful conversations.',icon:'📚'},
  {slug:'music',name:'Music',description:'Discover new sounds, share playlists and connect with students who love making or listening to music.',icon:'🎵'}
]
const groupIcons = {sport:'🎾',study:'📚',hobby:'✨',arts:'🎵',other:'🤝'}
const slugIcons = {running:'🏃'}
const categoryLabels = {sport:'Sports',study:'Study',hobby:'Hobbies',arts:'Music & arts',other:'Interests'}
const exampleScenes = {
  tennis:['🎾','A friendly game after class'], basketball:['🏀','A pickup game with new friends'],
  running:['🏃','A weekend run together'], music:['🎸','Sharing music after class'],
  reading:['📖','Finding the next great read']
}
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

const root=document.querySelector('.forum')
if(root){
  const preview=root.dataset.preview==='true'
  const list=root.querySelector('#forum-list')
  const status=root.querySelector('#forum-status')
  const editor=root.querySelector('#forum-editor')
  const topic=root.querySelector('#forum-topic')
  const school=root.querySelector('#forum-school')
  const search=root.querySelector('#forum-search')
  const groupList=root.querySelector('#community-groups')
  const groupDetail=root.querySelector('#community-group-detail')
  const groupFilter=root.querySelector('#forum-group')
  const groupSelect=editor?.querySelector('select[name=group_id]')
  const createToggle=root.querySelector('#community-create-toggle')
  const createForm=root.querySelector('#community-create-form')
  const more=root.querySelector('#forum-more')
  let user=null
  let posts=[]
  let groups=starterGroups.map(group=>({...group,id:null,member_count:0}))
  let selectedGroup=null
  let joinedGroupIds=new Set()
  let roster=[]
  let teamRoster=[]
  let rosterCount=0
  let rosterOffset=0
  let groupsReady=false
  let ready=false
  let hasMorePosts=false
  let hasMoreMembers=false
  let loadingPosts=false
  let messages=[]
  let events=[]
  let chatTimer=null
  let activeGroupChannel=null
  let groupRequest=0
  let postRequest=0
  const announce=text=>status.textContent=text
  const fail=()=>announce('Something went wrong. Please try again.')
  const initials=name=>name.split(/\s+/).slice(0,2).map(part=>part[0]).join('')

  function updateMoreButton(){
    if(!more) return
    more.hidden=preview||!db||!hasMorePosts
    more.disabled=loadingPosts
    more.textContent=loadingPosts?'Loading posts…':'Load older posts'
  }
  function updateComposerGroups(){
    if(!groupSelect) return
    const previous=groupSelect.value
    groupSelect.replaceChildren(new Option('Everyone in the community',''))
    if(groupsReady){
      for(const group of groups){
        if(joinedGroupIds.has(group.id)) groupSelect.add(new Option(group.name,group.id))
      }
    }
    const preferred=joinedGroupIds.has(previous)?previous:selectedGroup&&joinedGroupIds.has(selectedGroup.id)?selectedGroup.id:''
    groupSelect.value=preferred
  }
  function renderGroups(){
    if(groupList){
      const cards=groups.map(group=>{
        const card=button('',()=>selectGroup(group),'community-group-card')
        card.setAttribute('aria-pressed',String(selectedGroup?.id===group.id))
        const icon=element('span',slugIcons[group.slug]||starterGroups.find(item=>item.slug===group.slug)?.icon||groupIcons[group.category]||'🤝','community-group-icon')
        icon.setAttribute('aria-hidden','true')
        const copy=element('span','','community-group-copy')
        const summary=groupsReady?`${group.member_count||0} members${joinedGroupIds.has(group.id)?' · Joined':''}`:'Community preview'
        copy.append(element('strong',group.name),element('small',`${categoryLabels[group.category]||'Interests'} · ${summary}`))
        card.append(icon,copy)
        return card
      })
      groupList.replaceChildren(...cards)
    }
    if(groupFilter){
      const current=selectedGroup?.id||''
      groupFilter.replaceChildren(new Option('All communities',''))
      if(groupsReady){
        for(const group of groups) groupFilter.add(new Option(group.name,group.id))
      }
      groupFilter.value=current
    }
    updateComposerGroups()
  }
  function renderPeople(rows,teamOnly=false){
    const people=teamOnly?rows.filter(row=>row.role==='team'):rows
    if(!people.length) return element('p',teamOnly?'No team members have been assigned yet.':groupsReady?'No students have joined yet.':'Member lists will appear when community data is connected.','community-empty')
    const list=element('div','','community-group-people')
    for(const person of people){
      const label=person.role==='team'&&!teamOnly?`${person.member_name} · Team`:person.member_name
      list.append(element('span',label,'community-group-person'+(person.role==='team'?' team':'')))
    }
    return list
  }
  function safeMapLink(value){
    if(!value) return null
    try{
      const url=new URL(value)
      const host=url.hostname.toLowerCase()
      const mapHost=host==='maps.app.goo.gl'||host==='maps.apple.com'||host==='www.openstreetmap.org'||
        /^maps\.google\.[a-z.]+$/.test(host)||(/^www\.google\.[a-z.]+$/.test(host)&&url.pathname.startsWith('/maps'))
      return url.protocol==='https:'&&mapHost?url.href:null
    }catch{return null}
  }
  function renderGallery(group){
    const section=element('section','','community-gallery')
    section.append(element('h4','Community moments'))
    const gallery=element('div','','community-gallery-grid')
    const photos=posts.filter(post=>post.group_id===group.id&&/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(post.photo_data||'')).slice(0,3)
    for(const photo of photos){
      const image=element('img','','community-gallery-photo')
      image.src=photo.photo_data
      image.alt='Community photo shared by '+photo.author_name
      image.loading='lazy'
      gallery.append(image)
    }
    if(!photos.length){
      const scene=exampleScenes[group.slug]||[groupIcons[group.category]||'🤝','Your next shared moment']
      const image=element('img','','community-gallery-photo')
      image.src=root.dataset.campusPhoto
      image.alt='Illustrative Canadian campus scene'
      image.loading='lazy'
      gallery.append(image,element('div',scene[0]+'\n'+scene[1],'community-gallery-example'))
      section.append(element('p','Illustrative preview. Members can share their own photos in group posts below.','community-public-note'))
    }
    section.append(gallery)
    return section
  }
  function renderEvents(group){
    const section=element('section','','community-activity')
    section.append(element('h4','Upcoming meetups & activities'))
    const upcoming=events.filter(event=>new Date(event.starts_at).getTime()>=Date.now()).slice(0,6)
    if(!upcoming.length){
      section.append(element('p','No upcoming activities yet. Members can plan the first one.','community-empty'))
      if(exampleScenes[group.slug]){
        const idea=element('div','','community-event community-event-example')
        idea.append(element('span','MEETUP IDEA · EXAMPLE','community-category'),element('strong',exampleScenes[group.slug][1]),element('p','Choose a public meeting place and time together in the group chat.'))
        section.append(idea)
      }
    }
    for(const event of upcoming){
      const card=element('article','','community-event')
      const when=element('time',new Date(event.starts_at).toLocaleString([], {dateStyle:'medium',timeStyle:'short'}))
      when.dateTime=event.starts_at
      card.append(when,element('strong',event.title))
      if(event.description) card.append(element('p',event.description))
      if(event.location_name) card.append(element('span','📍 '+event.location_name))
      const href=safeMapLink(event.location_url)
      if(href) card.append(anchor('View meeting place on map ↗',href))
      if(user&&(event.created_by===user.id||group.created_by===user.id)){
        card.append(button('Cancel activity',async click=>{
          if(!confirm('Cancel this activity for everyone in the community?'))return
          click.currentTarget.disabled=true
          try{
            await checked(db.from('community_group_events').delete().eq('id',event.id))
            announce('Activity cancelled.')
            await loadGroupActivity(group)
          }catch(error){
            announce(error.message||'Could not cancel the activity. Please try again.')
            click.currentTarget.disabled=false
          }
        },'secondary'))
      }
      section.append(card)
    }
    section.append(button('Refresh activities',()=>loadGroupActivity(group),'secondary'))
    if(joinedGroupIds.has(group.id)){
      const form=element('form','','community-event-form')
      const heading=element('h5','Plan an activity')
      const title=Object.assign(element('input'),{name:'title',required:true,maxLength:100,placeholder:'e.g. Saturday tennis at the park'})
      const date=Object.assign(element('input'),{name:'starts_at',type:'datetime-local',required:true})
      date.setAttribute('aria-label','Date and time')
      const description=Object.assign(element('textarea'),{name:'description',maxLength:500,placeholder:'What should everyone bring? (optional)'})
      const place=Object.assign(element('input'),{name:'location_name',maxLength:120,placeholder:'Meeting place (optional)'})
      const map=Object.assign(element('input'),{name:'location_url',type:'url',maxLength:500,placeholder:'https://maps.google.com/... (optional)'})
      const submit=Object.assign(element('button','Create activity','primary'),{type:'submit'})
      form.append(heading,title,date,description,place,map,submit)
      form.onsubmit=async e=>{
        e.preventDefault()
        const starts_at=new Date(date.value)
        if(!Number.isFinite(starts_at.getTime())||starts_at.getTime()<=Date.now()){
          announce('Choose a future date and time for your activity.')
          return
        }
        if(map.value.trim()&&!safeMapLink(map.value.trim())){announce('Use a Google Maps, Apple Maps or OpenStreetMap link.');return}
        submit.disabled=true
        try{
          await checked(db.from('community_group_events').insert({group_id:group.id,title:title.value.trim(),description:description.value.trim(),location_name:place.value.trim()||null,location_url:map.value.trim()||null,starts_at:starts_at.toISOString()}))
          announce('Your activity is ready. Invite the group in chat!')
          await loadGroupActivity(group)
        }catch(error){announce(error.message||'Could not create this activity. Please try again.')}
        finally{submit.disabled=false}
      }
      section.append(form)
    }else section.append(element('p','Join this community to host an activity.','community-public-note'))
    return section
  }
  function chatHistory(area){
    const existing=[...area.querySelectorAll('.community-chat-message')]
    const existingIds=existing.map(item=>item.dataset.messageId)
    if(!messages.length){
      if(existing.length) area.replaceChildren()
      if(!area.querySelector('.community-chat-empty')){
        area.append(element('p','No messages yet. Say hello to the group!','community-chat-empty'))
      }
      return
    }
    const appendOnly=existingIds.length<=messages.length&&existingIds.every((id,index)=>id===messages[index].id)
    if(appendOnly&&existingIds.length===messages.length) return
    const keepAtBottom=area.scrollHeight-area.scrollTop-area.clientHeight<80
    const previousScrollTop=area.scrollTop
    let rows=messages
    let previousDay=''
    if(appendOnly){
      area.querySelector('.community-chat-empty')?.remove()
      if(existingIds.length) previousDay=new Date(messages[existingIds.length-1].created_at).toDateString()
      rows=messages.slice(existingIds.length)
    }else{
      area.replaceChildren()
    }
    for(const message of rows){
      const date=new Date(message.created_at)
      const day=date.toDateString()
      if(day!==previousDay){
        area.append(element('span',date.toLocaleDateString([], {weekday:'long',month:'long',day:'numeric'}),'community-chat-date'))
        previousDay=day
      }
      const mine=message.author===user?.id
      const row=element('div','','community-chat-row'+(mine?' mine':''))
      if(!mine){
        const avatar=element('span',initials(message.author_name).slice(0,2).toUpperCase()||'S','community-chat-avatar')
        avatar.setAttribute('aria-hidden','true')
        row.append(avatar)
      }
      const bubble=element('article','','community-chat-message'+(mine?' mine':''))
      bubble.dataset.messageId=message.id
      if(!mine) bubble.append(element('strong',message.author_name,'community-chat-author'))
      bubble.append(element('p',message.body),element('time',date.toLocaleTimeString([], {hour:'numeric',minute:'2-digit'})))
      row.append(bubble)
      area.append(row)
    }
    area.scrollTop=keepAtBottom?area.scrollHeight:previousScrollTop
  }
  function renderChat(group){
    const section=element('section','','community-activity community-chat')
    const heading=element('div','','community-chat-header')
    const avatar=element('span',slugIcons[group.slug]||groupIcons[group.category]||'🤝','community-chat-group-avatar')
    avatar.setAttribute('aria-hidden','true')
    const identity=element('div','','community-chat-group-identity')
    identity.append(element('strong',group.name),element('span',`${group.member_count||0} members · Group chat`))
    const refresh=button('↻',()=>loadGroupMessages(group),'community-chat-refresh')
    refresh.setAttribute('aria-label','Refresh group messages')
    refresh.title='Refresh messages'
    heading.append(avatar,identity,refresh)
    section.append(heading)
    if(!joinedGroupIds.has(group.id)){
      section.append(element('p','Join this community to read and chat with its members.','community-chat-locked'))
      return section
    }
    const history=element('div','','community-chat-history')
    history.setAttribute('role','log')
    history.setAttribute('aria-label',`Messages in ${group.name}`)
    history.setAttribute('aria-live','polite')
    chatHistory(history)
    const form=element('form','','community-chat-composer')
    const input=Object.assign(element('textarea'),{required:true,maxLength:1000,rows:1,placeholder:'Write a message…'})
    input.setAttribute('aria-label','Message the group')
    const send=element('button','','primary community-chat-send')
    send.type='submit'
    const sendIcon=element('span','➤','community-chat-send-icon')
    sendIcon.setAttribute('aria-hidden','true')
    const sendLabel=element('span','Send')
    send.append(sendIcon,sendLabel)
    send.disabled=true
    form.append(input,send)
    const updateComposer=()=>{
      input.style.height='auto'
      input.style.height=Math.min(input.scrollHeight,128)+'px'
      send.disabled=!input.value.trim()||send.dataset.sending==='true'
    }
    input.addEventListener('input',updateComposer)
    input.addEventListener('keydown',event=>{
      if(event.key==='Enter'&&!event.shiftKey){
        event.preventDefault()
        form.requestSubmit()
      }
    })
    form.onsubmit=async event=>{
      event.preventDefault()
      const body=input.value.trim()
      if(!body)return
      send.disabled=true
      send.dataset.sending='true'
      sendLabel.textContent='Sending…'
      try{
        await checked(db.from('community_group_messages').insert({group_id:group.id,body}))
        input.value=''
        input.style.height='auto'
        await loadGroupMessages(group)
        input.focus()
      }catch(error){announce(error.message||'Could not send this message. Please try again.')}
      finally{
        send.dataset.sending='false'
        sendLabel.textContent='Send'
        updateComposer()
      }
    }
    section.append(history,form,element('p','Press Enter to send · Shift + Enter for a new line','community-chat-hint'))
    return section
  }
  async function loadGroupMessages(group){
    if(selectedGroup?.id!==group.id||!joinedGroupIds.has(group.id)) return
    try{
      const rows=await checked(db.from('community_group_messages').select('id,author,author_name,body,created_at').eq('group_id',group.id).order('created_at',{ascending:false}).limit(100))
      if(selectedGroup?.id!==group.id||!joinedGroupIds.has(group.id))return
      messages=rows.reverse()
      const history=groupDetail?.querySelector('.community-chat-history')
      if(history) chatHistory(history)
    }catch(error){announce(error.message||'Group messages could not load.')}
  }
  async function loadGroupActivity(group){
    const request=++groupRequest
    try{
      const rows=await checked(db.from('community_group_events').select('id,title,description,location_name,location_url,starts_at,created_by').eq('group_id',group.id).gte('starts_at',new Date().toISOString()).order('starts_at').limit(20))
      if(request!==groupRequest||selectedGroup?.id!==group.id)return
      events=rows
      renderGroupDetail()
      if(joinedGroupIds.has(group.id)) await loadGroupMessages(group)
    }catch(error){announce(error.message||'Group activities could not load.')}
  }
  function watchGroupMessages(group){
    if(activeGroupChannel) db.removeChannel(activeGroupChannel)
    activeGroupChannel=null
    if(chatTimer)clearInterval(chatTimer)
    if(!db||!group?.id||!joinedGroupIds.has(group.id))return
    activeGroupChannel=db.channel('group-chat:'+group.id)
      .on('postgres_changes',{event:'INSERT',schema:'public',table:'community_group_messages',filter:'group_id=eq.'+group.id},()=>loadGroupMessages(group))
      .subscribe()
    chatTimer=setInterval(()=>{if(!document.hidden)loadGroupMessages(group)},20000)
  }
  function renderGroupDetail(){
    if(!groupDetail) return
    if(!selectedGroup){
      groupDetail.replaceChildren(element('p','Choose a community to see its team, members and posts.','community-empty'))
      return
    }
    const overview=element('div','','community-group-overview')
    const copy=element('div')
    copy.append(element('span',categoryLabels[selectedGroup.category]||'Community','community-category'),element('h3',selectedGroup.name),element('p',selectedGroup.description))
    const founder=user?.id===selectedGroup.created_by
    const join=founder?element('span','Organizer','community-organizer'):button(joinedGroupIds.has(selectedGroup.id)?'Leave community':'Join community',async event=>{
      event.currentTarget.disabled=true
      await changeMembership(selectedGroup)
      if(selectedGroup) renderGroupDetail()
    },'primary')
    if(!founder)join.disabled=!db||!groupsReady
    const actions=element('div','','row community-group-actions')
    actions.append(join)
    if(joinedGroupIds.has(selectedGroup.id))actions.append(button('Share a story or photo',()=>{
      editor.hidden=false
      groupSelect.value=selectedGroup.id
      editor.scrollIntoView({behavior:'smooth',block:'center'})
      editor.querySelector('input[name=title]').focus()
    },'secondary'))
    overview.append(copy,actions)
    const stats=element('div','','community-group-stats')
    stats.append(element('span',`${selectedGroup.member_count||0} members`),element('span',`${teamRoster.length} team members`))
    if(selectedGroup.location_name)stats.append(element('span','📍 '+selectedGroup.location_name))
    const note=element('p',groupsReady?'Joining makes your display name visible in this community’s public member list. Students from every college and study location are welcome.':'Live membership, team rosters and joining require the community database migration.','community-public-note')
    const rosters=element('div','','community-group-rosters')
    const team=element('section')
    team.append(element('h4','Community team'),renderPeople(teamRoster,true))
    const members=element('section')
    members.append(element('h4',`Members (${selectedGroup.member_count||0})`),renderPeople(roster))
    if(hasMoreMembers) members.append(button('Load more members',()=>loadRoster(selectedGroup,rosterOffset+50),'secondary'))
    rosters.append(team,members)
    const map=safeMapLink(selectedGroup.location_url)
    if(map)stats.append(anchor('See usual meeting place ↗',map))
    const experiences=element('div','','community-experiences')
    experiences.append(renderGallery(selectedGroup),renderEvents(selectedGroup),renderChat(selectedGroup))
    groupDetail.replaceChildren(overview,stats,note,rosters,experiences)
  }
  async function loadGroups(){
    const rows=await checked(db.from('community_groups').select('id,slug,name,description,sort_order,category,created_by,location_name,location_url,created_at').order('sort_order',{nullsFirst:false}).order('created_at'))
    groups=rows.map(row=>({...row,icon:starterGroups.find(group=>group.slug===row.slug)?.icon||'✦',member_count:0}))
    const [counts,mine]=await Promise.all([
      Promise.all(groups.map(async group=>{
        const {count,error}=await db.from('community_group_members').select('member',{count:'exact',head:true}).eq('group_id',group.id)
        if(error) throw error
        return count||0
      })),
      user?checked(db.from('community_group_members').select('group_id').eq('member',user.id)):Promise.resolve([])
    ])
    counts.forEach((count,index)=>{groups[index].member_count=count})
    joinedGroupIds=new Set(mine.map(row=>row.group_id))
    selectedGroup=groups.find(group=>group.id===selectedGroup?.id)||null
    groupsReady=true
    renderGroups()
    renderGroupDetail()
  }
  async function loadRoster(group,offset=0){
    if(!db||!group?.id) return
    if(offset===0){
      roster=[]
      teamRoster=[]
      rosterCount=0
      rosterOffset=0
      renderGroupDetail()
    }
    try{
      const [result,teamResult]=await Promise.all([
        db.from('community_group_members').select('member,member_name,role,joined_at',{count:'exact'})
          .eq('group_id',group.id).order('member_name').range(offset,offset+49),
        offset===0?db.from('community_group_members').select('member,member_name,role,joined_at')
          .eq('group_id',group.id).eq('role','team').order('member_name'):Promise.resolve({data:teamRoster,error:null})
      ])
      if(result.error) throw result.error
      if(teamResult.error) throw teamResult.error
      if(selectedGroup?.id!==group.id) return
      roster=offset===0?result.data:[...roster,...result.data]
      if(offset===0) teamRoster=teamResult.data
      rosterCount=result.count||0
      rosterOffset=roster.length
      hasMoreMembers=roster.length<rosterCount
      selectedGroup.member_count=rosterCount
      renderGroups()
      renderGroupDetail()
    }catch{
      announce('Community members could not load. Please try again.')
    }
  }
  async function selectGroup(group){
    if(!groupsReady||!group.id){
      announce('This community is temporarily unavailable. The all-community posts, comments and topic filters are still available below.')
      return
    }
    selectedGroup=group
    groupRequest++
    messages=[]
    events=[]
    roster=[]
    teamRoster=[]
    rosterCount=0
    hasMoreMembers=false
    renderGroups()
    renderGroupDetail()
    if(groupFilter) groupFilter.value=group.id||''
    if(groupsReady&&group.id) loadRoster(group)
    watchGroupMessages(group)
    await Promise.all([loadPosts(true),loadGroupActivity(group)])
  }
  async function changeMembership(group){
    if(!db||!groupsReady||!group.id){
      announce('Community membership will be available after the community migration is applied.')
      return
    }
    if(!user){
      location.href='/account/'
      return
    }
    const joining=!joinedGroupIds.has(group.id)
    try{
      if(joining){
        const profile=await checked(db.from('profiles').select('name').eq('id',user.id).single())
        if(!profile.name?.trim()){
          announce('Add a display name in your account before joining a community.')
          return
        }
        await checked(db.from('community_group_members').insert({group_id:group.id,member:user.id}))
      }else{
        await checked(db.from('community_group_members').delete().match({group_id:group.id,member:user.id}))
      }
      announce(joining?`You joined ${group.name}.`:`You left ${group.name}.`)
      await loadGroups()
      if(selectedGroup){
        if(!joining)messages=[]
        watchGroupMessages(selectedGroup)
        await Promise.all([loadRoster(selectedGroup),loadGroupActivity(selectedGroup)])
      }
    }catch(error){
      announce(error instanceof Error?error.message:'Could not update your community membership. Please try again.')
    }
  }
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
    article.id='post-'+post.id
    const person=element('div','','forum-person')
    const identity=element('div')
    identity.append(element('strong',post.author_name),element('p',post.demo?'Fictional example':new Date(post.created_at).toLocaleDateString(),'forum-meta'))
    person.append(element('span',initials(post.author_name),'forum-avatar'),identity)
    const community=groups.find(group=>group.id===post.group_id)
    const postLabel=[labels[post.category]||'Community post',schoolName(post.school),community?.name].filter(Boolean).join(' · ')
    article.append(person,element('span',postLabel,'forum-tag'),element('h3',post.title))
    if(community) article.dataset.group=community.slug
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
    const all=posts.length?posts:db&&selectedGroup?[]:examples
    const filtered=all.filter(post=>
      (!topic?.value||post.category===topic.value)&&
      (!school?.value||post.school===school.value)&&
      (!query||[post.title,post.body,schoolName(post.school),post.author_name,groups.find(group=>group.id===post.group_id)?.name].join(' ').toLowerCase().includes(query)))
    list.replaceChildren(...(preview?filtered.slice(0,3):filtered).map(card))
    const target=new URLSearchParams(location.search).get('post')
    if(target) document.getElementById('post-'+target)?.scrollIntoView({block:'center'})
    if(!filtered.length){
      const message=selectedGroup&&!posts.length
        ?`No posts in ${selectedGroup.name} yet. Join and start the conversation.`
        :'No discussions match. Try another topic or start a new conversation.'
      list.append(element('p',message,'muted'))
    }
    updateMoreButton()
  }
  async function loadPosts(reset=false){
    if(!db){draw();return false}
    if(!preview&&selectedGroup&&!selectedGroup.id){draw();return false}
    if(reset){
      postRequest++
      posts=[]
      hasMorePosts=true
      loadingPosts=false
    }else if(loadingPosts||!hasMorePosts) return
    const request=postRequest
    loadingPosts=true
    updateMoreButton()
    try{
      let query=db.from('community_posts').select('*').order('created_at',{ascending:false}).range(posts.length,posts.length+29)
      if(selectedGroup?.id) query=query.eq('group_id',selectedGroup.id)
      const batch=await checked(query)
      if(request!==postRequest) return
      posts=[...posts,...batch]
      hasMorePosts=batch.length===30
      draw()
      if(selectedGroup)renderGroupDetail()
      return true
    }catch{
      if(request===postRequest) announce('Community posts could not load. Please try again.')
      return false
    }finally{
      if(request===postRequest){
        loadingPosts=false
        updateMoreButton()
      }
    }
  }
  async function refresh(){
    if(!db){
      groupsReady=false
      renderGroups()
      draw()
      announce(preview?'Explore these sample stories.':'Connect Supabase and apply the community migration to enable groups and live posts.')
      return
    }
    try{
      let sessionUnavailable=false
      try{
        const {data,error}=await db.auth.getSession()
        if(error) throw error
        user=data.session?.user||null
      }catch{
        user=null
        sessionUnavailable=true
      }
      let groupsUnavailable=false
      if(!preview){
        try{
          await loadGroups()
        }catch{
          groupsReady=false
          groups=starterGroups.map(group=>({...group,id:null,member_count:0}))
          selectedGroup=null
          joinedGroupIds=new Set()
          roster=[]
          teamRoster=[]
          renderGroups()
          renderGroupDetail()
          groupsUnavailable=true
        }
      }
      ready=true
      const loaded=await loadPosts(true)
      if((groupsUnavailable||sessionUnavailable)&&loaded){
        const issue=groupsUnavailable?'Groups are unavailable until their database setup is complete.':'Sign-in status could not be checked.'
        announce(`${issue} Public posts, comments and topic filters remain available.`)
      }else if(loaded&&!posts.length&&!selectedGroup){
        announce('No community posts yet. These fictional stories show how the community works.')
      }
      if(!preview&&user&&new URLSearchParams(location.search).get('compose')==='1'&&editor) editor.hidden=false
    }catch(error){
      groupsReady=false
      renderGroups()
      announce(error instanceof Error?`Community data could not load: ${error.message}`:'Community data could not load. Apply the community migrations and refresh.')
    }
  }
  root.querySelector('#forum-compose')?.addEventListener('click',()=>{
    if(!db||!ready){announce('Connect Supabase and apply the community migration to publish.');return}
    if(!user){location.href='/account/';return}
    editor.hidden=false
    editor.querySelector('input[name=title]').focus()
  })
  createToggle?.addEventListener('click',()=>{
    if(!db||!groupsReady){announce('Connect Supabase and apply the interactive community migration to create groups.');return}
    if(!user){location.href='/account/';return}
    createForm.hidden=!createForm.hidden
    if(!createForm.hidden)createForm.elements.name.focus()
  })
  root.querySelector('#community-create-cancel')?.addEventListener('click',()=>{createForm.hidden=true})
  createForm?.addEventListener('submit',async event=>{
    event.preventDefault()
    if(!user||!groupsReady)return
    const submit=createForm.querySelector('button[type=submit]')
    const name=createForm.elements.name.value.trim()
    const description=createForm.elements.description.value.trim()
    const category=createForm.elements.category.value
    const location_name=createForm.elements.location_name.value.trim()||null
    const location_url=createForm.elements.location_url.value.trim()||null
    if(!name||!description||!Object.hasOwn(categoryLabels,category))return
    if(location_url&&!safeMapLink(location_url)){announce('Use a Google Maps, Apple Maps or OpenStreetMap link.');return}
    submit.disabled=true
    try{
      const profile=await checked(db.from('profiles').select('name').eq('id',user.id).single())
      if(!profile.name?.trim()){announce('Add a display name in your account before creating a community.');return}
      const created=await checked(db.from('community_groups').insert({name,description,category,location_name,location_url}).select('id').single())
      createForm.reset()
      createForm.hidden=true
      await loadGroups()
      const group=groups.find(item=>item.id===created.id)
      if(group)await selectGroup(group)
      announce('Your community is ready. Invite others to join and plan an activity!')
    }catch(error){announce(error.message||'Could not create the community. Please try again.')}
    finally{submit.disabled=false}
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
      const profile=await checked(db.from('profiles').select('name').eq('id',user.id).single())
      if(!profile.name?.trim()){
        announce('Add a display name in your account before publishing.')
        return
      }
      const photo_data=await preparePhoto(data.get('photo'))
      const category=data.get('category')
      const post={
        category,school:data.get('school')||null,
        title:data.get('title').trim(),body:data.get('body').trim(),
        rating:category==='review'?Number(data.get('rating')):null,photo_data
      }
      const groupId=data.get('group_id')
      if(groupId) post.group_id=groupId
      await checked(db.from('community_posts').insert(post))
      editor.reset()
      editor.elements.school.required=false
      root.querySelector('#rating-field').hidden=true
      editor.hidden=true
      await refresh()
    }catch(error){announce(error instanceof Error?error.message:'Could not publish the post. Join that community and set a display name before posting there.')}
    finally{submit.disabled=false}
  })
  groupFilter?.addEventListener('change',()=>{
    const group=groups.find(item=>item.id===groupFilter.value)||null
    if(group) selectGroup(group)
    else{
      selectedGroup=null
      groupRequest++
      if(chatTimer)clearInterval(chatTimer)
      if(activeGroupChannel){db.removeChannel(activeGroupChannel);activeGroupChannel=null}
      messages=[]
      events=[]
      roster=[]
      renderGroups()
      renderGroupDetail()
      loadPosts(true)
    }
  })
  for(const control of [topic,school,search]) control?.addEventListener('input',draw)
  more?.addEventListener('click',()=>loadPosts())
  if(!preview){
    renderGroups()
    renderGroupDetail()
  }
  draw()
  refresh()
}
