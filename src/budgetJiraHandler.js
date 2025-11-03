import api, { route } from '@forge/api';
import { storage } from '@forge/api';

export async function getProjectBudgetFromJira(projectKey) {
  try {
    console.log(`Fetching budget for project: ${projectKey}`);
    
    const response = await api.asApp().requestJira(route`/rest/api/3/search/jql`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        jql: `project = "${projectKey}" AND issuetype in ("Initiative", "Project")`,
        fields: ['customfield_10059', 'summary', 'issuetype'],
        maxResults: 50
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`API Error: ${response.status} - ${errorText}`);
      return { 
        success: false, 
        error: `API returned ${response.status}: ${errorText}`,
        found: false
      };
    }

    const data = await response.json();
    console.log(`Found ${data.issues ? data.issues.length : 0} initiative/project issues`);
    
    let foundBudget = null;
    const budgetSources = [];

    if (data.issues && data.issues.length > 0) {
      const sortedIssues = data.issues.sort((a, b) => {
        if (a.fields.issuetype.name === 'Initiative') return -1;
        if (b.fields.issuetype.name === 'Initiative') return 1;
        return 0;
      });

      for (const issue of sortedIssues) {
        const budget = issue.fields.customfield_10059;
        console.log(`Issue ${issue.key} (${issue.fields.issuetype.name}): budget =`, budget);
        
        if (budget !== null && budget !== undefined && !foundBudget) {
          const budgetValue = parseFloat(budget);
          if (!isNaN(budgetValue) && budgetValue > 0) {
            foundBudget = budgetValue;
            console.log(`Using budget from ${issue.key}: $${budgetValue}`);
          }
        }

        if (budget !== null && budget !== undefined) {
          const budgetValue = parseFloat(budget);
          if (!isNaN(budgetValue)) {
            budgetSources.push({
              issueKey: issue.key,
              issueSummary: issue.fields.summary,
              issueType: issue.fields.issuetype.name,
              budget: budgetValue,
              isUsed: budgetValue === foundBudget
            });
          }
        }
      }
    }

    console.log(`Final budget: $${foundBudget} from ${budgetSources.length} sources`);

    return { 
      success: true, 
      totalBudget: foundBudget || 0,
      budgetSources,
      found: foundBudget !== null && foundBudget > 0
    };
  } catch (err) {
    console.error('Error getting project budget from Jira:', err);
    return { 
      success: false, 
      error: err.message,
      found: false 
    };
  }
}

export async function initializeBudgetFromJira(projectKey) {
  try {
    const budgetResult = await getProjectBudgetFromJira(projectKey);
    
    if (!budgetResult.success) {
      return { success: false, error: budgetResult.error };
    }

    if (!budgetResult.found) {
      return { success: false, error: 'No budget found in Jira for this project' };
    }

    const budgetData = {
      initialBudget: budgetResult.totalBudget,
      expenses: [],
      currentTotal: 0,
      currency: 'USD',
      createdAt: new Date().toISOString(),
      budgetSources: budgetResult.budgetSources,
      initializedFrom: 'jira'
    };

    await storage.set(`projectBudget:${projectKey}`, budgetData);
    return { success: true, budgetData };
  } catch (err) {
    console.error('Error initializing budget from Jira:', err);
    return { success: false, error: err.message };
  }
}