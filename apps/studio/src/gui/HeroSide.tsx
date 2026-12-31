// Who the pages of the screen Hero are about. It stands on the left on every one of them, those of a game too: portrait, name, level, the main numbers, and the others to change to.
import { progressOf, look } from '@fukuro/rules'
import { jump } from '../game/book.ts'
import { levelWords } from '../game/numbers.ts'
import type { Studio } from '../studio.ts'
import { personOf, pictureOf } from '../ui/people.tsx'
import { masterOf, numbersFor, whatOf } from './hero.ts'
import { HeroFrame } from './making/parts.tsx'
import { Who } from './Who.tsx'
import './making/making.css'

const NUMBERS = [['hp', 'Hit points'], ['ac', 'Armor'], ['attack', 'Attack'], ['fort', 'Fortitude'], ['ref', 'Reflex'], ['will', 'Will']] as const
export function HeroSide({ studio, id }: { studio: Studio; id: string }) {
  const { content, snapshot: { shown } } = studio.session!
  const person = personOf(shown, id)
  const { classes, kin } = whatOf(shown, content, id)
  const master = masterOf(shown, id)
  const { main } = numbersFor(shown, id, content)
  const { level, ready } = look(shown, content, (w) => progressOf(w, id))
  return (
    <div className="g-whose" data-ui-skip>
      <HeroFrame aria-label={`${person.name}, to the page Hero`} face={person.face} picture={pictureOf(studio, person)} back={person.back} name={person.name} lines={[levelWords(classes, level), kin, ...(master ? [`Goes with ${master.name}`] : []), ...(ready > 0 ? [<em key="ready">{ready === 1 ? 'A level is ready' : `${ready} levels are ready`}</em>] : [])]} numbers={NUMBERS.map(([key, name]) => ({ name, value: main.find((it) => it.key === key)!.value }))} onPress={() => { if (studio.desk!.page !== 'hero') jump(studio, 'hero') }}>
        {studio.desk!.party.length > 1 && <Who studio={studio} />}
      </HeroFrame>
    </div>
  )
}
