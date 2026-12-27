import { load } from 'cheerio/slim'
import type { ObsBundle } from '../src/obs'
import { OBS, ObsError, type ObsClient } from './obsClient'
import { parseGrades, parseSchedule, parseTranscript } from './obsParser'

type Kind = 'grades' | 'transcript' | 'schedule'
const pages = { grades: 'ogr0201', transcript: 'ogr0721', schedule: 'ogr0205' }

function optionKind(text: string) {
  const label = text.toLocaleLowerCase('tr-TR').replace(/[.\s]+/g, '')
  if (/^(çap|çiftanadal)(programı)?($|[:(–-])/.test(label)) return 'cap'
  if (/^(anadal|normal)(programı)?($|[:(–-])/.test(label)) return 'normal'
}

// OBS can render just the selected program. Use only values offered by that page.
function programSelector(html: string) {
  const $ = load(html)
  for (const node of $('form select[name]:not(:disabled)').toArray()) {
    const select = $(node)
    const choices = select.find('option').toArray().map(option => ({
      kind: optionKind($(option).text()), value: $(option).val(), disabled: $(option).is(':disabled')
    }))
    const active = choices.find(o => o.value === select.val()) ?? choices[0]
    const cap = choices.find(o => o.kind === 'cap' && !o.disabled)
    if (active?.kind !== 'normal' || typeof cap?.value !== 'string' || !cap.value || active.value === cap.value) continue
    return { $, select, value: cap.value }
  }
}

async function secondListing(client: ObsClient, kind: Kind, path: string, html: string) {
  const selector = programSelector(html)
  if (!selector) return
  const { $, select, value } = selector
  const form = select.closest('form')
  const action = new URL(form.attr('action') || path, new URL(path, OBS))
  if (action.origin !== OBS || action.pathname.toLowerCase() !== '/ogrenci/' + pages[kind] + '/default.aspx' ||
      action.username || action.password || form.find('input[name=txtPassword]').length)
    throw new ObsError('unexpected_page','listing_form')
  const button = form.find('input[name],button[name]').filter((_, el) => {
    const field = $(el)
    if (field.is(':disabled,[type=hidden],[type=password]')) return false
    const label = (field.attr('value') || field.text()).trim().toLocaleLowerCase('tr-TR')
    const knownId = /(?:^|[_$])btnListele(?:_input)?$/i.test(field.attr('id') || field.attr('name') || '')
    return (knownId && !label) || ((knownId || field.is('button,[type=submit]')) && /^(listele|göster|sorgula)$/.test(label))
  }).first()
  const name = select.attr('name')!
  // Web Forms may wrap the same select change in setTimeout. Never evaluate remote script.
  const postback = select.attr('onchange')?.replace(/\\(['"])/g,'$1')
    .match(/__doPostBack\(\s*['"]([^'"]+)['"],\s*['"]['"]\)/)
  if (!button.length && postback?.[1] !== name) throw new ObsError('unexpected_page','listing_control')
  const fields = new URLSearchParams()
  form.find('input[name]:not(:disabled),select[name]:not(:disabled)').each((_, node) => {
    const field = $(node), type = field.attr('type')?.toLowerCase()
    if (type && ['submit','button','image','file','password','reset'].includes(type)) return
    if ((type === 'checkbox' || type === 'radio') && !field.is(':checked')) return
    const current = field.val()
    if (typeof current === 'string') fields.append(field.attr('name')!, current)
  })
  if (!fields.has('__VIEWSTATE') || !fields.has('__EVENTVALIDATION')) throw new ObsError('unexpected_page','listing_state')
  fields.set(name, value)
  if (button.length) fields.set(button.attr('name')!, button.attr('value') || 'Listele')
  else {
    fields.set('__EVENTTARGET', name)
    fields.set('__EVENTARGUMENT', '')
  }
  const result = await client.page(action.href, fields).catch(error=>{
    if(error instanceof ObsError && error.code==='session_expired') throw error
    throw new ObsError('obs_unavailable','listing_request')
  })
  const response = load(result.html)
  if (new URL(result.url).pathname.toLowerCase().includes('login.aspx') || response('input[name=txtPassword]').length)
    throw new ObsError('session_expired')
  const selected = response('select[name]').filter((_, el) => response(el).attr('name') === name).first()
  response('script,style').remove()
  if (/(?:ders|veri|kay[ıi]t)\s+bulunamad[ıi]|(?:çap|ç[iİ]ft\s*ana\s*dal)[^.!?]{0,50}(?:bulunmamaktadır|yoktur)/i.test(response.root().text())) return
  if (selected.val() !== value || optionKind(selected.find('option:selected').text()) !== 'cap') return
  return result.html
}

export async function readProgramPage(client: ObsClient, kind: Kind, path: string, warnings: string[]): Promise<ObsBundle> {
  const html = await client.academicPage(path)
  const main: ObsBundle = kind === 'schedule' ? { schedule: parseSchedule(html) }
    : kind === 'grades' ? { grades: parseGrades(html) } : { transcript: parseTranscript(html) }
  const rows = main.schedule?.meetings ?? main.grades?.terms ?? main.transcript?.terms ?? []
  if (rows.some(row => row.programKind === 'cap')) return main
  try {
    const second = await secondListing(client, kind, path, html)
    if (!second) return main
    if (main.schedule) {
      const extra = parseSchedule(second)
      if (extra.period !== main.schedule.period || !extra.meetings.length ||
          JSON.stringify(extra.meetings) === JSON.stringify(main.schedule.meetings)) return main
      main.schedule.meetings.forEach(m => { m.programKind ??= 'normal' })
      main.schedule.meetings.push(...extra.meetings.map(m => ({ ...m, programKind: 'cap' as const })))
    } else if (main.grades) {
      const extra = parseGrades(second)
      if (JSON.stringify(extra.terms) !== JSON.stringify(main.grades.terms))
        main.grades.terms.push(...extra.terms.map(t => ({ ...t, programKind: 'cap' as const })))
    } else if (main.transcript) {
      const extra = parseTranscript(second)
      if (JSON.stringify(extra.terms) !== JSON.stringify(main.transcript.terms))
        main.transcript.terms.push(...extra.terms.map(t => ({ ...t, programKind: 'cap' as const })))
    }
  } catch (error) {
    if (error instanceof ObsError && error.code === 'session_expired') throw error
    const stage=error instanceof ObsError ? error.stage : undefined
    const reason=stage?.startsWith('listing_') ? stage.slice(8) : 'table'
    warnings.push('cap_' + kind + ':' + reason)
  }
  return main
}
