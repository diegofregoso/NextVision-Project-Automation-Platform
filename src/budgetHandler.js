import { storage } from '@forge/api';
import api, { route } from '@forge/api';


export async function getProjectBudget(projectKey) {
  try {
    const budgetData = await storage.get(`projectBudget:${projectKey}`) || {
      initialBudget: 0,
      expenses: [],
      currentTotal: 0,
      currency: 'USD'
    };
    return { success: true, budgetData };
  } catch (err) {
    console.error('Error getting budget:', err);
    return { success: false, error: err.message };
  }
}


export async function addExpense(projectKey, description, amount, accountId) {
  try {
    if (!description || !amount || amount <= 0) {
      return { success: false, error: 'Description and valid amount are required' };
    }

    const budgetData = await storage.get(`projectBudget:${projectKey}`) || {
      initialBudget: 0,
      expenses: [],
      currentTotal: 0,
      currency: 'USD'
    };

    const newExpense = {
      id: Date.now().toString(),
      description,
      amount: parseFloat(amount),
      date: new Date().toISOString(),
      userAccountId: accountId
    };

    budgetData.expenses.push(newExpense);
    budgetData.currentTotal = budgetData.expenses.reduce((sum, exp) => sum + exp.amount, 0);
    
    await storage.set(`projectBudget:${projectKey}`, budgetData);

    return { 
      success: true, 
      budgetData,
      expense: newExpense
    };
  } catch (err) {
    console.error('Error adding expense:', err);
    return { success: false, error: err.message };
  }
}


export async function confirmExpense(projectKey, expenseId) {
  try {
    const budgetData = await storage.get(`projectBudget:${projectKey}`);
    if (!budgetData) {
      return { success: false, error: 'Budget data not found' };
    }

    const expense = budgetData.expenses.find(exp => exp.id === expenseId);
    if (expense) {
      expense.confirmed = true;
      await storage.set(`projectBudget:${projectKey}`, budgetData);
    }

    return { success: true, budgetData };
  } catch (err) {
    console.error('Error confirming expense:', err);
    return { success: false, error: err.message };
  }
}


export async function getAllJiraProjects() {
  try {
    const response = await api.asApp().requestJira(route`/rest/api/3/project/search`);
    const projectsData = await response.json();
    
    if (projectsData && projectsData.values) {
      const projects = projectsData.values.map(project => ({
        key: project.key,
        name: project.name,
        avatarUrl: project.avatarUrls?.['32x32']
      }));
      return { success: true, projects };
    } else {
      return { success: false, error: 'No projects found', projects: [] };
    }
  } catch (err) {
    console.error('Error getting Jira projects:', err);
    return { success: false, error: err.message, projects: [] };
  }
}