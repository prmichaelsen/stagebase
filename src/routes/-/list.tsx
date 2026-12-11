/**
 * /list — "List your mic" route.
 *
 * Entry points that link here:
 *   - "Run a mic? List it" on the index (empty-day state) next to "Know one? Tell us"
 *   - Similar link on the event detail page near "Tell us more"
 *
 * The route is thin: head + meta, then the ListMicFlow component.
 */

import { createFileRoute } from '@tanstack/react-router'
import { ListMicFlow } from '~/components/ListMicFlow'
import { PageColumn } from '~/components/PageColumn'

export const Route = createFileRoute('/-/list')({
  head: () => ({
    meta: [
      { title: 'List your mic · Stagebase' },
      { name: 'description', content: 'Host an open mic or jam in the Valley? Add your listing to Stagebase.' },
    ],
  }),
  component: ListPage,
})

function ListPage() {
  return (
    <PageColumn>
      <ListMicFlow />
    </PageColumn>
  )
}
