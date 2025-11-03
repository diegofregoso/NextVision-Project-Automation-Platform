import Resolver from '@forge/resolver';
import { storage } from '@forge/api';
import api, { route } from '@forge/api';
import { getPhases, savePhases } from './phases.js';
import { processStep1, processStep2, processStep3, processStep4, processStep5} from './projectCreator.js';
import { storyDateHandler } from './storyDateHandler.js';
import { getProjectBudget, addExpense, confirmExpense, getAllJiraProjects } from './budgetHandler.js';
import { getProjectBudgetFromJira, initializeBudgetFromJira } from './budgetJiraHandler.js';
import { checkDueDates, checkBudgetAlerts } from './notificationHandler.js';


const resolver = new Resolver();

resolver.define("storyDateHandler", storyDateHandler);

resolver.define('getBaseUrlFunction', async () => {
  try {
    const res = await api.asUser().requestJira(route`/rest/api/3/serverInfo`);
    const data = await res.json();
    return { success: true, baseUrl: data.baseUrl };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

resolver.define('getPhases-function', async () => {
  try {
    const phases = await getPhases();
    if (phases && Array.isArray(phases)) {
      const sortedPhases = [...phases].sort((a, b) => {
        const orderA = a.order || 999;
        const orderB = b.order || 999;
        return orderA - orderB;
      });
      return sortedPhases;
    }
    return phases || [];
  } catch (err) {
    console.error('Error getting phases:', err);
    return [];
  }
});

resolver.define('savePhases-function', async (req) => {
  try {
    const { newPhases } = req.payload;
    if (!Array.isArray(newPhases)) throw new Error('Phases must be an array');
    await savePhases(newPhases);
    return { status: 'ok', message: `${newPhases.length} phases saved` };
  } catch (err) {
    console.error('Error saving phases:', err);
    return { status: 'error', error: err.message };
  }
});

resolver.define('saveProjectJob-function', async (req) => {
  try {
    const { projectKey } = req.payload;
    const leadAccountId = req.context.accountId;

    const existingData = await storage.get(`projectJob:${projectKey}`) || {};
    await storage.set(`projectJob:${projectKey}`, { ...existingData, ...req.payload, leadAccountId });
    await storage.set(`projectStep:${projectKey}`, 0);

    return { success: true };
  } catch (err) {
    console.error('Error saving project job:', err);
    return { success: false, error: err.message };
  }
});

resolver.define('processStep5-function', async (req) => {
  try {
    const { projectKey, phases } = req.payload;

    const existingData = await storage.get(`projectJob:${projectKey}`) || {};
    await storage.set(`projectJob:${projectKey}`, { ...existingData, phases });

    const result = await processStep5(projectKey);
    return { ...result, projectKey };
  } catch (err) {
    console.error('Error in processStep5-function:', err);
    return { success: false, error: err.message };
  }
});

resolver.define('processStep-function', async (req) => {
  try {
    const { projectKey, step } = req.payload;
    if (!projectKey || step === undefined) return { success: false, error: 'Project key and step required' };

    switch(step) {
      case 1: return await processStep1(projectKey);
      case 2: return await processStep2(projectKey);
      case 3: return await processStep3(projectKey);
      case 4: return await processStep4(projectKey);
      case 5: return await processStep5(projectKey);
      default: return { success: false, error: 'Unknown step' };
    }
  } catch (err) {
    console.error('Error processing step:', err);
    return { success: false, error: err.message };
  }
});


resolver.define('getProjectBudget-function', async (req) => {
  const { projectKey } = req.payload;
  return await getProjectBudget(projectKey);
});

resolver.define('addExpense-function', async (req) => {
  const { projectKey, description, amount } = req.payload;
  return await addExpense(projectKey, description, amount, req.context.accountId);
});

resolver.define('confirmExpense-function', async (req) => {
  const { projectKey, expenseId } = req.payload;
  return await confirmExpense(projectKey, expenseId);
});

resolver.define('getAllJiraProjects-function', async () => {
  return await getAllJiraProjects();
});

resolver.define('getProjectBudgetFromJira-function', async (req) => {
  const { projectKey } = req.payload;
  return await getProjectBudgetFromJira(projectKey);
});

resolver.define('initializeBudgetFromJira-function', async (req) => {
  const { projectKey } = req.payload;
  return await initializeBudgetFromJira(projectKey);
});

resolver.define('checkDueDates-function', async () => {
  return await checkDueDates();
});

resolver.define('checkBudgetAlerts-function', async () => {
  return await checkBudgetAlerts();
});

export const handler = resolver.getDefinitions();
export { storyDateHandler };