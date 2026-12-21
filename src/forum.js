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
        const icon=element('span',group.icon,'community-group-icon')
        icon.setAttribute('aria-hidden','true')
        const copy=element('span','','community-group-copy')
        const summary=groupsReady?`${group.member_count||0} members${joinedGroupIds.has(group.id)?' · Joined':''}`:'Community preview'
        copy.append(element('strong',group.name),element('small',summary))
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
  function renderGroupDetail(){
    if(!groupDetail) return
    if(!selectedGroup){
      groupDetail.replaceChildren(element('p','Choose a community to see its team, members and posts.','community-empty'))
      return
    }
    const overview=element('div','','community-group-overview')
    const copy=element('div')
    copy.append(element('h3',selectedGroup.name),element('p',selectedGroup.description))
    const join=button(joinedGroupIds.has(selectedGroup.id)?'Leave community':'Join community',async event=>{
      event.currentTarget.disabled=true
      await changeMembership(selectedGroup)
      if(selectedGroup) renderGroupDetail()
    },'primary')
    join.disabled=!db||!groupsReady
    overview.append(copy,join)
    const stats=element('div','','community-group-stats')
    stats.append(element('span',`${selectedGroup.member_count||0} members`),element('span',`${teamRoster.length} team members`))
    const note=element('p',groupsReady?'Joining makes your display name visible in this community’s public member list. Students from every college and study location are welcome.':'Live membership, team rosters and joining require the community database migration.','community-public-note')
    const rosters=element('div','','community-group-rosters')
    const team=element('section')
    team.append(element('h4','Community team'),renderPeople(teamRoster,true))
    const members=element('section')
    members.append(element('h4',`Members (${selectedGroup.member_count||0})`),renderPeople(roster))
    if(hasMoreMembers) members.append(button('Load more members',()=>loadRoster(selectedGroup,rosterOffset+50),'secondary'))
    rosters.append(team,members)
    groupDetail.replaceChildren(overview,stats,note,rosters)
  }
  async function loadGroups(){
    const rows=await checked(db.from('community_groups').select('id,slug,name,description,sort_order').order('sort_order'))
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
    roster=[]
    teamRoster=[]
    rosterCount=0
    hasMoreMembers=false
    renderGroups()
    renderGroupDetail()
    if(groupFilter) groupFilter.value=group.id||''
    if(groupsReady&&group.id) loadRoster(group)
    await loadPosts(true)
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
      if(selectedGroup) await loadRoster(selectedGroup)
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
