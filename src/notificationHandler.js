import { storage } from '@forge/api';
import api, { route } from '@forge/api';


export async function checkDueDates() {
  try {
    console.log('Checking for due date notifications...');

    
    const jql = 'duedate >= now() AND duedate <= endOfDay(7) AND status not in (Done, Closed)';
    
    const response = await api.asApp().requestJira(route`/rest/api/3/search/jql`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        jql: jql,
        fields: ['summary', 'duedate', 'issuetype', 'project', 'status', 'assignee'],
        maxResults: 200
      })
    });
    
    const data = await response.json();
    
    if (data.errorMessages && data.errorMessages.length > 0) {
      console.error('JQL Error:', data.errorMessages[0]);
      return { 
        success: false,
        error: data.errorMessages[0],
        issues: []
      };
    }
    
    if (!data || !data.issues || !Array.isArray(data.issues)) {
      console.log('No issues found or invalid response structure:', data);
      return { 
        success: true,
        issues: []
      };
    }
    
    const issues = data.issues;
    console.log(`Found ${issues.length} issues approaching due date`);
    
    
    const issuesByProject = organizeIssuesByProject(issues);
    
    return { 
      success: true,
      message: `Found ${issues.length} issues due in the next 7 days`,
      issues: issues,
      issuesByProject: issuesByProject,
      totalIssues: issues.length
    };
  } catch (error) {
    console.error('Error in due date check:', error);
    return { 
      success: false, 
      error: error.message,
      issues: [],
      issuesByProject: {}
    };
  }
}


export async function checkBudgetAlerts() {
  try {
    console.log('Checking for budget alerts...');

    
    let allKeys = [];
    try {
      const queryResult = await storage.query().limit(100).getMany();
      allKeys = queryResult.results || [];
    } catch (storageError) {
      console.error('Error querying storage:', storageError);
      
      return await getBudgetProjectsFallback();
    }

    const budgetProjects = [];
    const budgetAlerts = [];
    
    if (Array.isArray(allKeys)) {
      for (const item of allKeys) {
        if (item && item.key && item.key.startsWith('projectBudget:')) {
          const projectKey = item.key.replace('projectBudget:', '');
          if (item.value && item.value.initialBudget > 0) {
            budgetProjects.push({
              key: projectKey,
              budgetData: item.value
            });
            
            
            const alerts = await checkProjectBudgetAlerts(projectKey, item.value);
            budgetAlerts.push(...alerts);
          }
        }
      }
    }
    
    console.log(`Found ${budgetProjects.length} projects with budget data`);
    
    return { 
      success: true,
      message: `Checked ${budgetProjects.length} projects, found ${budgetAlerts.length} alerts`,
      projects: budgetProjects,
      alerts: budgetAlerts,
      totalAlerts: budgetAlerts.length
    };
  } catch (error) {
    console.error('Error in budget alerts:', error);
    return { 
      success: false,
      error: error.message,
      projects: [],
      alerts: []
    };
  }
}


async function getBudgetProjectsFallback() {
  const budgetProjects = [];
  const budgetAlerts = [];
  
  
  return {
    success: true,
    message: 'Using fallback method for budget projects',
    projects: budgetProjects,
    alerts: budgetAlerts,
    totalAlerts: budgetAlerts.length
  };
}


function organizeIssuesByProject(issues) {
  const projects = {};
  
  issues.forEach(issue => {
    const projectKey = issue.fields.project.key;
    const projectName = issue.fields.project.name;
    
    if (!projects[projectKey]) {
      projects[projectKey] = {
        name: projectName,
        key: projectKey,
        issues: []
      };
    }
    
    const dueDate = new Date(issue.fields.duedate);
    const now = new Date();
    const daysDiff = Math.ceil((dueDate - now) / (1000 * 60 * 60 * 24));
    
    let priority = 'low';
    if (daysDiff <= 2) priority = 'high';
    else if (daysDiff <= 4) priority = 'medium';
    
    projects[projectKey].issues.push({
      key: issue.key,
      summary: issue.fields.summary,
      issueType: issue.fields.issuetype?.name || 'Unknown',
      dueDate: issue.fields.duedate,
      daysUntilDue: daysDiff,
      priority: priority,
      status: issue.fields.status?.name || 'Unknown',
      assignee: issue.fields.assignee?.displayName || 'Unassigned'
    });
  });
  
  return projects;
}


async function checkProjectBudgetAlerts(projectKey, budgetData) {
  const alerts = [];
  
  if (!budgetData || budgetData.initialBudget <= 0) {
    return alerts;
  }
  
  const percentage = (budgetData.currentTotal / budgetData.initialBudget) * 100;
  const notificationLevels = [30, 50, 80, 100];
  
  for (const level of notificationLevels) {
    if (percentage >= level) {
      const notifiedLevels = await storage.get(`budgetNotifications:${projectKey}`) || [];
      
      if (!notifiedLevels.includes(level)) {
        alerts.push({
          projectKey: projectKey,
          level: level,
          percentage: percentage,
          initialBudget: budgetData.initialBudget,
          currentTotal: budgetData.currentTotal,
          remaining: budgetData.initialBudget - budgetData.currentTotal,
          isNew: true
        });
        
        
        notifiedLevels.push(level);
        await storage.set(`budgetNotifications:${projectKey}`, notifiedLevels);
      } else {
        alerts.push({
          projectKey: projectKey,
          level: level,
          percentage: percentage,
          initialBudget: budgetData.initialBudget,
          currentTotal: budgetData.currentTotal,
          remaining: budgetData.initialBudget - budgetData.currentTotal,
          isNew: false
        });
      }
    }
  }
  
  return alerts;
}