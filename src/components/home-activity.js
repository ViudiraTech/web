import { activitySection } from './activity.js';

export function homeActivity(events = [], state = 'loading') {
  return activitySection(events, state, {
    limit: 4,
    compact: true,
    title: '最新进展',
    copy: '来自 GitHub 的公开提交、发布与讨论。',
  });
}
