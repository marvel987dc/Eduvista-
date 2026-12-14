import './community.css'
import { memberEditor,memberDashboard } from './member.js'
import { safeContactEmail, safeLinkedIn } from './student-profile-data.js'
import { schools } from './catalog.js'
import { db } from './db.js'

const root = document.querySelector('#community')
const el = (tag, props, ...children) => {
  const node = Object.assign(document.createElement(tag), props)
  node.append(...children)
  return node
}
const box = (className, ...items) => el('div', { className }, ...items)
const note = text => el('p', { className: 'muted' }, text)
const link = (text, href) => el('a', { href }, text)
const status = note('')
status.setAttribute('role', 'status')
const content = box('stack')
const show = (...nodes) => content.replaceChildren(...nodes)
const read = async query => {
  const { data, error } = await query
  if (error) throw error
  return data
}
const run = async (action, control) => {
  status.textContent = ''
  if (control) control.disabled = true
  try {
    await action()
  } catch (error) {
    status.textContent = error.message || 'Please try again.'
  } finally {
    if (control) control.disabled = false
  }
}
const button = (text, action) => el('button', {
  type: 'button', onclick: e => run(action, e.currentTarget)
}, text)
const form = (save, ...items) => el('form', {
  className: 'card stack',
  onsubmit(e) {
    e.preventDefault()
    run(() => save(e.submitter?.value), e.submitter)
  }
}, ...items)
const label = (text, input) => el('label', { className: 'stack' }, text, input)
const submit = text => el('button', { type: 'submit', value: text }, text)
const title = text => el('h2', {}, text)
const message = id => link('Message', '/messages/?to=' + encodeURIComponent(id))
let me

function selectInstitution(current = '') {
  const select = el('select', {}, el('option', { value: '' }, 'No preference'),
    ...schools.map(school => el('option', { value: school.slug }, school.name)))
  select.value = current
  return select
}

function auth() {
  const joining = root.dataset.page==='join'
  let registering = joining || new URLSearchParams(location.search).get('mode') === 'signup'
  const heading = title('')
  const help = note('')
  const email = el('input', { type: 'email', required: true, autocomplete: 'email', placeholder: 'you@example.com' })
  const password = el('input', { type: 'password', required: true })
  const reveal = button('Show', () => {
    password.type = password.type === 'password' ? 'text' : 'password'
    reveal.textContent = password.type === 'password' ? 'Show' : 'Hide'
    reveal.setAttribute('aria-label', reveal.textContent + ' password')
  })
  reveal.className = 'password-toggle'
  reveal.setAttribute('aria-label','Show password')
  password.id = 'community-password'
  const passwordField = box('stack', el('label', { htmlFor: password.id }, 'Password'), box('password-field', password, reveal))
  const interest = selectInstitution()
  const interestField = label('Institution of interest (optional)', interest)
  const primary = submit('')
  const alternate = button('', () => {
    registering = !registering
    status.textContent = ''
    update()
    email.focus()
  })
  alternate.className = 'account-link'
  const prompt = el('span', {})
  function update() {
    heading.textContent = registering ? (joining?'Create your member account':'Create your account') : 'Welcome back'
    help.textContent = registering ? 'Build your profile and meet students across Canada.' : 'Sign in to your student network.'
    interestField.hidden = !registering
    password.minLength = registering ? 8 : 1
    password.placeholder = registering ? 'At least 8 characters' : 'Enter your password'
    password.autocomplete = registering ? 'new-password' : 'current-password'
    primary.textContent = registering ? 'Create account' : 'Sign in'
    primary.disabled = !db
    prompt.textContent = registering ? 'Already a member?' : 'New to EduVista?'
    alternate.textContent = registering ? 'Sign in' : 'Create account'
  }
  const panel = form(async () => {
    if (!db) return
    const credentials = { email: email.value.trim(), password: password.value }
    const { session } = await read(registering ? db.auth.signUp({ ...credentials, options: { ...(joining?{emailRedirectTo:location.origin+'/join/'}:{}), data: { news_school: interest.value || null } } }) : db.auth.signInWithPassword(credentials))
    if (session) return location.reload()
    password.value = ''
    registering = false
    update()
    status.textContent = 'Check your email to confirm your account, then sign in.'
  }, heading, help, label('Email address', email), passwordField, interestField, primary, box('auth-switch', prompt, alternate))
  panel.classList.add('auth-form')
  update()
  show(panel)
}

async function account() {
  const p = await read(db.from('profiles').select('*').eq('id', me).single())
  const name = el('input', { value: p.name || '', required: true, maxLength: 80, autocomplete: 'nickname' })
  const program = el('input', { value: p.program || '', maxLength: 120, placeholder: 'e.g. Computer Science' })
  const bio = el('textarea', { value: p.bio || '', maxLength: 500, placeholder: 'What do you study? What do you enjoy outside class?' })
  const visible = el('input', { type: 'checkbox', checked: p.visible })
  const extended = Object.hasOwn(p,'school')
  const school = selectInstitution(p.school || '')
  const text = (field,maxLength,placeholder='') => el('input',{value:p[field]||'',maxLength,placeholder})
  const story = field => el('textarea',{value:p[field]||'',maxLength:1500})
  const city = text('city',80,'Toronto')
  const origin = text('origin',80,'Colombia')
  const arrival = el('input',{type:'date',value:p.arrived_on||'',min:'1900-01-01',max:new Date().toISOString().slice(0,10)})
  const canada = story('canada_experience')
  const campus = story('campus_experience')
  const advice = story('recommendations')
  const restaurants = el('textarea',{value:p.favorite_restaurants||'',maxLength:500})
  const activities = el('textarea',{value:p.favorite_activities||'',maxLength:500})
  const email = text('contact_email',254,'Optional contact address')
  email.type = 'email'
  const linkedin = text('linkedin',300,'https://www.linkedin.com/in/your-profile')
  linkedin.type = 'url'
  const profileExtras = extended ? box('stack',
    title('Your story'),label('Institution you attend',school),
    box('profile-fields',label('City in Canada',city),label('Home country',origin),label('Arrival date in Canada',arrival)),
    label('Living in Canada',canada),label('Campus experience',campus),label('Recommendations',advice),
    title('Icebreakers'),label('Favorite restaurants and food spots',restaurants),label('Favorite things to do',activities),
    title('Contact details'),note('Optional. These details are shown to members who can view your profile. Leave blank to keep them private.'),
    label('Contact email (optional)',email),label('LinkedIn profile URL (optional)',linkedin)
  ) : note('Apply the student profile migration to add your story, interests and contact details.')
  const extendedValues = () => {
    if(!extended) return {}
    if(email.value.trim() && !safeContactEmail(email.value.trim())) throw Error('Enter a valid contact email.')
    if(linkedin.value.trim() && !safeLinkedIn(linkedin.value.trim())) throw Error('Use a LinkedIn profile URL beginning with https://www.linkedin.com/in/.')
    return {school:school.value||null,city:city.value.trim(),origin:origin.value.trim(),arrived_on:arrival.value||null,
      canada_experience:canada.value.trim(),campus_experience:campus.value.trim(),recommendations:advice.value.trim(),
      favorite_restaurants:restaurants.value.trim(),favorite_activities:activities.value.trim(),contact_email:email.value.trim(),linkedin:linkedin.value.trim()}
  }
  const initials = el('span', { className: 'member-initials' })
  function refreshInitials() {
    initials.textContent = name.value.trim().split(/\s+/).slice(0,2).map(word => word.charAt(0)).join('').toUpperCase() || 'EV'
  }
  refreshInitials()
  const editor = form(async () => {
    if (!name.value.trim()) throw Error('Enter your display name.')
    await read(db.from('profiles').update({
      name: name.value.trim(), program: program.value.trim(), bio: bio.value.trim(), visible: visible.checked, ...extendedValues()
    }).eq('id', me).select('id').single())
    refreshInitials()
    status.textContent = 'Profile saved.'
  }, box('profile-heading', initials, title('Profile details')),
  box('profile-fields', label('Display name', name), label('Program', program)), label('About you', bio),
  box('visibility-setting', el('label', {}, visible, ' Show my profile in the student network'),
    note('Existing contacts can still see your profile and message you when you leave the directory.')),
  box('row',submit('Save changes'),link('View my profile','/student/?id='+encodeURIComponent(me)),button('Sign out',async () => {
    await read(db.auth.signOut())
    location.reload()
  })))
  editor.classList.add('profile-editor')
  show(box('member-welcome stack',title(p.member_joined_at?'Your member space':'Become an EduVista member'),note('Publish your own student profile, add photos and help future students.'),link(p.member_joined_at?'Open member space':'Become a member',p.member_joined_at?'/member/':'/join/','primary')),editor)
  const pref = await read(db.from('news_preferences').select('school').eq('user_id',me).maybeSingle())
  const interest = selectInstitution(pref?.school || '')
  const preference = form(async () => {
    await read(db.from('news_preferences').upsert({user_id: me, school: interest.value || null}, { onConflict: 'user_id' }))
    status.textContent = 'News preference saved.'
  }, title('News preference'), label('Institution of interest', interest),
  note('Choose a campus to see its headlines alongside Canadian education news.'),
  box('row', submit('Save preference'), link('Read news', '/news/')))
  preference.classList.add('profile-editor')
  content.append(preference)
}

async function directory(staffMode) {
  const schools = staffMode ? await read(db.from('staff').select('school').eq('user_id', me)) : []
  if (staffMode && !schools.length) return show(note('Institutional staff access required.'))
  const [people, badges, saved] = await Promise.all([
    read(db.from('profiles').select('*').eq('visible', true).neq('id', me).order('name')),
    read(db.from('ambassadors').select('user_id,school')),
    staffMode ? [] : read(db.from('favorites').select('student').eq('owner', me))
  ])
  const search = el('input', { type: 'search', placeholder: 'Name, program or institution' })
  const filter = el('select', {}, ...schools.map(s => el('option', {}, s.school)))
  const only = el('input', { type: 'checkbox' })
  const verified = el('input', { type: 'checkbox' })
  const grid = box('grid')
  const draw = () => {
    const school = filter.value
    grid.replaceChildren()
    const rows = [...people]
    if (staffMode) {
      for (const b of badges.filter(b => b.school === school)) {
        if (!rows.some(p => p.id === b.user_id)) rows.push({ id: b.user_id, name: 'Unlisted · ' + b.user_id })
      }
    }
    for (const p of rows) {
      const endorsements = badges.filter(b => b.user_id === p.id).map(b => b.school)
      const active = staffMode ? endorsements.includes(school) : saved.some(s => s.student === p.id)
      if ((only.checked && !active) || (verified.checked && !endorsements.length)) continue
      if (![p.name, p.program, ...endorsements].join(' ').toLowerCase().includes(search.value.trim().toLowerCase())) continue
      const action = staffMode ? (active ? 'Revoke verification' : 'Verify ambassador') : (active ? 'Unsave' : 'Save')
      grid.append(box('card stack', title(p.name || 'Student'), note(p.program || ''), p.bio || '',
        ...endorsements.map(s => el('span', { className: 'pill' }, 'Verified · ' + s)),
        box('row', p.visible ? message(p.id) : '', button(action, async () => {
          if (staffMode && !confirm(action + ' for ' + p.name + ' (' + p.id + ') at ' + school + '?')) return
          const table = db.from(staffMode ? 'ambassadors' : 'favorites')
          const values = staffMode ? { school, user_id: p.id } : { owner: me, student: p.id }
          await read(active ? table.delete().match(values) : table.insert(values))
          await directory(staffMode)
        }))))
    }
    if (!grid.childElementCount) grid.append(note('No students match this view.'))
  }
  search.oninput = filter.onchange = only.onchange = verified.onchange = draw
  show(title(staffMode ? 'Ambassador verification' : 'Student directory and saved profiles'), staffMode ? label('Institution · check enrolment and student ID before verifying', filter) : link('Edit my profile', '/account/'),
    label('Find students', search), box('row', el('label', {}, only, staffMode ? ' My ambassadors' : ' Saved'),
      staffMode ? '' : el('label', {}, verified, ' Verified ambassadors')), grid)
  draw()
}

async function messages() {
  const to = new URLSearchParams(location.search).get('to')
  const recent = await read(db.from('messages').select('sender,recipient').order('id', { ascending: false }).limit(500))
  const ids = [...new Set(recent.map(m => m.sender === me ? m.recipient : m.sender))]
  const contacts = ids.length ? await read(db.from('profiles').select('name,id').in('id', ids)) : []
  show(box('row', link('Find students', '/network/'), button('Refresh', messages)),
    box('row', ...ids.map(id => link(contacts.find(p => p.id === id)?.name || 'Student', '/messages/?to=' + id))))
  if (!to || to === me) return content.append(note('Choose a conversation or find a student to message.'))
  const peer = await read(db.from('profiles').select('name,id').eq('id', to).single())
  const history = await read(db.from('messages').select('*')
    .or('sender.eq.' + peer.id + ',recipient.eq.' + peer.id).order('id', { ascending: false }).limit(100))
  const body = el('textarea', { required: true, maxLength: 2000 })
  content.append(title(peer.name || 'Student'), ...history.reverse().map(m => box('card',
    note((m.sender === me ? 'You' : peer.name) + ' · ' + new Date(m.created_at).toLocaleString()), m.body)),
  form(async () => {
    if (!body.value.trim()) throw Error('Write a message first.')
    await read(db.from('messages').insert({ sender: me, recipient: peer.id, body: body.value.trim() }))
    await messages()
    content.querySelector('textarea')?.focus()
  }, label('New message', body), submit('Send')))
}

if (root) {
  root.replaceChildren(status, content)
  run(async () => {
    if (!db) {
      status.textContent = 'Connect Supabase to enable student accounts and messaging.'
      return auth()
    }
    const { session } = await read(db.auth.getSession())
    if (!session) return auth()
    me = session.user.id
    const page = root.dataset.page
    if (page === 'join') return memberEditor(content,me)
    if (page === 'member') return memberDashboard(content,me)
    if (page === 'account') return account()
    if (page === 'messages') return messages()
    return directory(page === 'dashboard')
  })
}
