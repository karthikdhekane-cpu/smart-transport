import { expect, preparePortalPage, test } from './fixtures';

test('four separate authenticated portals share trip and attendance events without exposing other students', async ({ browser, page }) => {
  test.setTimeout(180_000);
  const contexts = await Promise.all([1, 2, 3].map(() => browser.newContext({ baseURL: 'http://127.0.0.1:3137', serviceWorkers: 'block' })));
  try {
    const [student, parent, admin] = await Promise.all(contexts.map(context => context.newPage()));
    await Promise.all([student, parent, admin].map(preparePortalPage));
    await Promise.all([student.goto('/student'), parent.goto('/parent'), admin.goto('/admin')]);
    const cards = [student, parent, admin].map(p => p.getByRole('article', { name: 'Journey Synthetic bus', exact: true }));
    for (const card of cards) await expect(card.getByTestId('journey-trip')).toHaveText('No active trip');
    await page.goto('/driver/trip');
    const started = page.waitForResponse(response => response.url().endsWith('/api/trips') && response.request().method() === 'POST');
    await page.getByRole('button', { name: /Start Trip/ }).click();
    expect((await started).status()).toBe(201);
    for (const card of cards) await expect(card.getByTestId('journey-trip')).toHaveText('Active trip', { timeout: 20_000 });
    await page.goto('/driver/attendance');
    const picked = page.waitForResponse(response => response.url().endsWith('/api/attendance') && response.request().method() === 'POST');
    await page.getByRole('button', { name: 'Pick Up', exact: true }).click();
    expect((await picked).status()).toBe(201);
    for (const card of cards) await expect(card.getByTestId('journey-occupancy')).toContainText('Recorded on board: 1', { timeout: 20_000 });
    for (const card of cards.slice(0, 2)) {
      await expect(card.getByTestId('journey-personal-status')).toContainText('Picked up');
      await expect(card.getByRole('list', {name:'Recorded attendance'})).toHaveCount(0);
    }
    await expect(cards[2].getByRole('list', {name:'Recorded attendance'})).toContainText('Synthetic student one');
    await page.goto('/driver');
    const driver = page.getByRole('article', { name:'Journey Synthetic bus', exact:true });
    await expect(driver.getByTestId('journey-occupancy')).toContainText('Recorded on board: 1');
    await parent.getByRole('combobox', {name: 'Linked student'}).selectOption('regression-student-two');
    await expect(parent.getByRole('article', {name: 'Journey Synthetic bus two'})).toBeVisible();
    await expect(parent.getByTestId('journey-personal-status')).toHaveCount(0);
    await parent.getByRole('combobox', {name: 'Linked student'}).selectOption('regression-student');
    await expect(cards[1].getByTestId('journey-personal-status')).toContainText('Picked up');
    await page.goto('/driver/attendance');
    const dropped = page.waitForResponse(response => response.url().endsWith('/api/attendance') && response.request().method() === 'POST');
    await page.getByRole('button', { name:'Drop Off', exact:true }).click();
    expect((await dropped).status()).toBe(201);
    for (const card of cards) await expect(card.getByTestId('journey-occupancy')).toContainText('Recorded on board: 0', { timeout: 20_000 });
    for (const card of cards.slice(0, 2)) await expect(card.getByTestId('journey-personal-status')).toContainText('Dropped off');
    await parent.route('**/api/journey*', route => route.abort());
    await expect(parent.getByText('Disconnected — shared journey unavailable')).toBeVisible({timeout: 20_000});
    await expect(cards[1]).toHaveCount(0);
    await page.goto('/driver/trip');
    const ended = page.waitForResponse(response => new URL(response.url()).pathname.startsWith('/api/trips/') && response.request().method() === 'PUT');
    await page.getByRole('button', {name:/End Trip/}).click();
    expect((await ended).status()).toBe(200);
    await expect(cards[0].getByTestId('journey-trip')).toHaveText('No active trip', {timeout:20_000});
    await expect(cards[2].getByTestId('journey-trip')).toHaveText('No active trip', {timeout:20_000});
    expect((await student.request.get('/api/journey')).status()).toBe(401);
  } finally {
    await Promise.all(contexts.map(context => context.close()));
  }
});

test('admin assignment changes propagate to the assigned student, parent and driver dashboards', async ({ browser, page }) => {
  test.setTimeout(180_000);
  const contexts = await Promise.all([1, 2, 3].map(() => browser.newContext({ baseURL: 'http://127.0.0.1:3137', serviceWorkers: 'block' })));
  try {
    const [student, parent, driver] = await Promise.all(contexts.map(context => context.newPage()));
    await Promise.all([student, parent, driver].map(preparePortalPage));
    await Promise.all([student.goto('/student'), parent.goto('/parent'), driver.goto('/driver')]);
    const original = 'Journey Synthetic bus';
    const next = 'Journey Synthetic bus two';
    await expect(driver.getByRole('article', {name: original, exact:true}).getByTestId('journey-assigned')).toHaveText('Assigned students: 1');
    await page.goto('/admin/students');
    const form = page.getByRole('region', {name:'Live student assignment'});
    await form.getByRole('combobox', {name:'Student to assign'}).selectOption('regression-student');
    await form.getByRole('combobox', {name:'New student bus'}).selectOption('regression-bus-two');
    await form.getByRole('button', {name:'Save assignment'}).click();
    await expect(form.getByText('Assignment saved to Firebase')).toBeVisible();
    for (const person of [student,parent]) await expect(person.getByRole('article', {name:next, exact:true})).toBeVisible({timeout:20_000});
    await expect(driver.getByTestId('journey-assigned')).toHaveText('Assigned students: 0', {timeout:20_000});
    await form.getByRole('combobox', {name:'New student bus'}).selectOption('regression-bus');
    await form.getByRole('button', {name:'Save assignment'}).click();
    for (const person of [student,parent]) await expect(person.getByRole('article', {name:original, exact:true})).toBeVisible({timeout:20_000});
    await expect(driver.getByTestId('journey-assigned')).toHaveText('Assigned students: 1', {timeout:20_000});
    // Explicitly choose a stop for the student's assigned bus. No automatic first-stop assignment.
    await form.getByRole('combobox',{name:'Student to assign'}).selectOption('regression-student-two');
    await form.getByRole('combobox',{name:'Student to assign'}).selectOption('regression-student');
    await expect(form.getByRole('combobox',{name:'Pickup stop'})).toHaveValue('');
    await form.getByRole('combobox',{name:'Pickup stop'}).selectOption('regression-stop-two');
    await form.getByRole('button',{name:'Save assignment'}).click();
    await expect(form.getByRole('row').filter({hasText:'Synthetic stop two'})).toBeVisible();
    for(const person of [student,parent])await expect(person.getByText('Synthetic stop two · Pickup stop',{exact:true})).toBeVisible({timeout:20000});
    await page.goto('/admin/bus-assignment');
    const routeForm = page.getByRole('region', {name:'Live route assignment'});
    await routeForm.getByRole('combobox', {name:'Bus to assign'}).selectOption('regression-bus');
    await routeForm.getByRole('button', {name:'Clear current assignment'}).click();
    for (const person of [student,parent,driver]) await expect(person.getByRole('article', {name:original, exact:true})).toContainText('Route: Not assigned', {timeout:20_000});
    await routeForm.getByRole('combobox', {name:'New route'}).selectOption('regression-route');
    await routeForm.getByRole('button', {name:'Save assignment'}).click();
    for (const person of [student,parent,driver]) await expect(person.getByRole('article', {name:original, exact:true})).toContainText('Route: Synthetic route', {timeout:20_000});
    for(const person of [student,parent]) await expect(person.getByText('Synthetic stop two · Pickup stop',{exact:true})).toHaveCount(0);
    await page.goto('/admin/driver-assignment');
    const driverForm = page.getByRole('region', {name:'Live driver assignment'});
    await driverForm.getByRole('combobox', {name:'Bus to assign'}).selectOption('regression-bus');
    await driverForm.getByRole('button', {name:'Clear current assignment'}).click();
    await expect(driver.getByText('No assigned bus available')).toBeVisible({timeout:20_000});
    for (const person of [student,parent]) await expect(person.getByRole('article', {name:original, exact:true})).toContainText('Driver: Not assigned', {timeout:20_000});
    await driverForm.getByRole('combobox', {name:'New driver'}).selectOption('regression-driver');
    await driverForm.getByRole('button', {name:'Save assignment'}).click();
    await expect(driver.getByRole('article', {name:original, exact:true})).toBeVisible({timeout:20_000});
    for (const person of [student,parent]) await expect(person.getByRole('article', {name:original, exact:true})).toContainText('Driver: Synthetic driver', {timeout:20_000});
  } finally {
    await Promise.all(contexts.map(context => context.close()));
  }
});

test('Firebase login rejects every mismatched portal selection and clears the session', async ({ page }) => {
  test.setTimeout(180_000);
  const accounts = JSON.parse(process.env.CAMPBUS_E2E_ACCOUNTS || '{}');
  const roles = ['student', 'admin', 'parent', 'driver'];
  for (const selected of roles) {
    for (const actual of roles.filter(role => role !== selected)) {
      await page.goto('/login');
      await page.getByRole('button', { name: new RegExp('enter as ' + selected, 'i') }).click();
      const account = accounts[actual];
      await page.locator('input[type=text]').fill(account.email);
      await page.locator('input[type=password]').fill(account.password);
      const alert = page.waitForEvent('dialog').then(async dialog => {
        const message = dialog.message();
        await dialog.accept();
        return message;
      });
      await page.getByRole('button', {name:/sign in as/i}).click();
      expect(await alert).toContain('not authorized');
      await expect(page.getByRole('button', {name:/sign in as/i})).toBeEnabled();
      expect(new URL(page.url()).pathname).toBe('/login');
      expect((await page.request.get('/api/auth/verify')).status()).toBe(401);
      expect((await page.context().cookies()).some(c => c.name === 'campbus_portal_session')).toBe(false);
    }
  }
  await page.goto('/student');
  await expect(page.getByRole('region', {name:'Live shared journey'})).toBeVisible();
  await page.evaluate(() => window.location.assign('/admin'));
  await page.waitForURL('**/student');
  await page.getByRole('button', {name:'Sign out'}).click();
  await page.waitForURL('**/login');
});
