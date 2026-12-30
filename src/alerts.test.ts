import fs from 'node:fs';
import { assert, test } from 'vitest';

test('câu báo trong biểu mẫu hiện ra lúc đang điền thì trình đọc màn hình phải đọc được (WCAG 4.1.3)', () => {
  for (const f of ['AssignForm', 'ProjectForm', 'StepForm', 'TripForm']) {
    const views = fs.readFileSync(new URL(`./views/${f}.tsx`, import.meta.url), 'utf8'), warns = views.match(/<p className="warn wide"[^>]*>/g) ?? [];
    assert.isNotEmpty(warns, f);
    for (const x of warns) assert.include(x, 'role="alert"', f);
  }
});
