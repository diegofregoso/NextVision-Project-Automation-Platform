import api, { route, storage } from '@forge/api';
import { calculatePhaseDates } from './dateCalculator.js';
import { quickSetStatus } from './projectStatus.js';

const CUSTOM_FIELD_NAMES = [
  'Project Phase', 'Project Budget', 'Additional Costs', 'Hourly Rate',
  'Planned Start Date', 'Planned End Date', 'Activity Percentage',
  'Estimated Hours', 'Logged Hours', 'Calculated Duration',
  'Rescheduling Status', 'Audit Notes', 'Notification Triggered'
];

let fieldContextCache = null;
let schemesCache = null;


export async function processStep1(projectKey) {
  try {
    const data = await storage.get(`projectJob:${projectKey}`);
    if (!data) throw new Error(`No project data for ${projectKey}`);

    await quickSetStatus(projectKey, 1, 'Creating project...', false);

    const createResponse = await createBaseProject(data);
    if (!createResponse.success) {
      await quickSetStatus(projectKey, -1, `Project creation failed: ${createResponse.error}`, true);
      return { success: false, error: createResponse.error };
    }

    data.projectId = createResponse.projectId;
    await storage.set(`projectJob:${projectKey}`, data);
    await storage.set(`projectStep:${projectKey}`, 1);

    await quickSetStatus(projectKey, 1, 'Project created successfully', false);
    return { success: true, projectId: createResponse.projectId };
  } catch (err) {
    console.error('Step 1 error:', err);
    await quickSetStatus(projectKey, -1, 'Project creation failed', true);
    return { success: false, error: err.message };
  }
}


export async function processStep2(projectKey) {
  try {
    const data = await storage.get(`projectJob:${projectKey}`);
    if (!data) throw new Error(`No project data found for ${projectKey}`);

    await quickSetStatus(projectKey, 2, 'Associating custom fields...', false);

    await addProjectToFieldContextsOptimized(data.projectId);

    await storage.set(`projectStep:${projectKey}`, 2);
    await quickSetStatus(projectKey, 2, 'Custom fields associated', false);

    return { success: true };
  } catch (err) {
    console.error('Step 2 error:', err);
    await quickSetStatus(projectKey, -1, 'Custom field association failed', true);
    return { success: false, error: err.message };
  }
}


export async function processStep3(projectKey) {
  try {
    const data = await storage.get(`projectJob:${projectKey}`);
    if (!data) throw new Error(`No project data found for ${projectKey}`);

    await quickSetStatus(projectKey, 3, 'Associating schemes...', false);

    await associateSchemesToProjectOptimized(data.projectId);

    await storage.set(`projectStep:${projectKey}`, 3);
    await quickSetStatus(projectKey, 3, 'Schemes associated', false);

    return { success: true };
  } catch (err) {
    console.error('Step 3 error:', err);
    await quickSetStatus(projectKey, -1, 'Scheme association failed', true);
    return { success: false, error: err.message };
  }
}


export async function processStep4(projectKey) {
  try {
    const data = await storage.get(`projectJob:${projectKey}`);
    if (!data) throw new Error(`No project data for ${projectKey}`);

    if (data.projectBudget && isNaN(Number(data.projectBudget))) {
      throw new Error("Project budget must be a valid number");
    }

    await quickSetStatus(projectKey, 4, 'Creating base issues (Initiative and Project)...', false);

    
    const formattedStartDate = data.startDate ? new Date(data.startDate).toISOString().split('T')[0] : null;
    const formattedEndDate = data.endDate ? new Date(data.endDate).toISOString().split('T')[0] : null;

    
    const initiativePayload = {
      fields: {
        project: { key: data.projectKey },
        issuetype: { name: 'Initiative' },
        summary: `${data.projectName} - Initiative`,
        customfield_10059: data.projectBudget ? Number(data.projectBudget) : null, 
        customfield_10015: formattedStartDate,          
        duedate: formattedEndDate             
      }
    };

    const initiativeResp = await api.asUser().requestJira(route`/rest/api/3/issue`, {
      method: 'POST',
      headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(initiativePayload)
    });

    if (!initiativeResp.ok) {
      const text = await initiativeResp.text();
      throw new Error(`Failed to create Initiative: ${text}`);
    }
    const initiative = await initiativeResp.json();

    
    const projectPayload = {
      fields: {
        project: { key: data.projectKey },
        issuetype: { name: 'Project' },
        summary: `${data.projectName} - Project`,
        customfield_10059: data.projectBudget ? Number(data.projectBudget) : null,
        customfield_10015: formattedStartDate,
        duedate: formattedEndDate,
        parent: { key: initiative.key }
      }
    };

    const projectResp = await api.asUser().requestJira(route`/rest/api/3/issue`, {
      method: 'POST',
      headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(projectPayload)
    });

    if (!projectResp.ok) {
      const text = await projectResp.text();
      throw new Error(`Failed to create Project issue: ${text}`);
    }
    const projectIssue = await projectResp.json();

    
    await storage.set(`projectIssues:${projectKey}`, {
      initiativeKey: initiative.key,
      projectIssueKey: projectIssue.key
    });

    await storage.set(`projectStep:${projectKey}`, 4);
    await quickSetStatus(projectKey, 4, 'Base issues created successfully', false);

    return { success: true, initiativeKey: initiative.key, projectIssueKey: projectIssue.key };
  } catch (err) {
    console.error('Step 4 error:', err);
    await quickSetStatus(projectKey, -1, 'Base issue creation failed', true);
    return { success: false, error: err.message };
  }
}


export async function processStep5(projectKey) {
  try {
    const data = await storage.get(`projectJob:${projectKey}`);
    if (!data) throw new Error(`No project data for ${projectKey}`);

    const projectIssues = await storage.get(`projectIssues:${projectKey}`);
    if (!projectIssues || !projectIssues.projectIssueKey) {
      throw new Error(`Project issue not found for ${projectKey}`);
    }

    await quickSetStatus(projectKey, 5, 'Creating epics for each phase...', false);

    
    const phasesWithDates = calculatePhaseDates(data.startDate, data.endDate, data.phases || []);

    const epicKeys = [];

    for (const phase of phasesWithDates) {
      const epicPayload = {
        fields: {
          project: { key: data.projectKey },
          issuetype: { name: 'Epic' },
          summary: phase.name,
          description: {
            type: "doc",
            version: 1,
            content: [
              {
                type: "paragraph",
                content: [
                  { type: "text", text: `Phase: ${phase.name} (${phase.percentage}%)` }
                ]
              }
            ]
          },
          customfield_10015: phase.startDate, 
          duedate: phase.dueDate,  
          customfield_10018: projectIssues.projectIssueKey, 
          customfield_10091: phase.percentage
        }
      };

      const epicResp = await api.asUser().requestJira(route`/rest/api/3/issue`, {
        method: 'POST',
        headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify(epicPayload)
      });

      if (!epicResp.ok) {
        const text = await epicResp.text();
        throw new Error(`Failed to create Epic "${phase.name}": ${text}`);
      }

      const epic = await epicResp.json();
      epicKeys.push({ phaseName: phase.name, epicKey: epic.key });
    }

    
    await storage.set(`projectEpics:${projectKey}`, epicKeys);
    await storage.set(`projectStep:${projectKey}`, 5);
    await quickSetStatus(projectKey, 5, 'All epics created successfully', false);

    
    await storage.delete(`projectJob:${projectKey}`);
    await storage.delete(`projectStep:${projectKey}`);
    await storage.delete(`projectIssues:${projectKey}`);
    await storage.delete(`projectEpics:${projectKey}`);

    return { success: true, epics: epicKeys };

  } catch (err) {
    console.error('Step 5 error:', err);
    await quickSetStatus(projectKey, -1, 'Epic creation failed', true);
    return { success: false, error: err.message };
  }
}



export async function createBaseProject(data) {
  try {
    const resp = await api.asUser().requestJira(route`/rest/api/3/project`, {
      method: 'POST',
      headers: { 'Accept': 'application/json','Content-Type': 'application/json' },
      body: JSON.stringify({
        key: data.projectKey,
        name: data.projectName,
        projectTypeKey: "software",
        projectTemplateKey: "com.pyxis.greenhopper.jira:gh-scrum-template",
        leadAccountId: data.leadAccountId
      })
    });
    if (!resp.ok) {
      const text = await resp.text();
      return { success: false, error: text };
    }
    const projectData = await resp.json();
    return { success: true, projectId: projectData.id };
  } catch (err) {
    console.error('Error creating project:', err);
    return { success: false, error: err.message };
  }
}

async function addProjectToFieldContextsOptimized(projectId) {
  if (!fieldContextCache) {
    const fieldsResp = await api.asApp().requestJira(route`/rest/api/3/field`);
    const allFields = await fieldsResp.json();
    fieldContextCache = allFields.filter(f => CUSTOM_FIELD_NAMES.includes(f.name));
  }

  const promises = fieldContextCache.map(async (field) => {
    const contextResp = await api.asApp().requestJira(route`/rest/api/3/field/${field.id}/context`);
    const contextData = await contextResp.json();
    if (contextData.values && contextData.values.length > 0) {
      const contextId = contextData.values[0].id;
      await api.asApp().requestJira(route`/rest/api/3/field/${field.id}/context/${contextId}/project`, {
        method: 'PUT',
        headers: { 'Accept': 'application/json','Content-Type': 'application/json' },
        body: JSON.stringify({ projectIds: [projectId] })
      });
    }
  });

  await Promise.allSettled(promises);
}

async function associateSchemesToProjectOptimized(projectId) {
  const WORKFLOW_SCHEME_NAME = 'NPAP: Main Workflow Scheme';
  const SCREEN_SCHEME_NAME = 'NPAP: Main Screen Scheme';
  const WORK_TYPE_SCHEME_NAME = 'NPAP: Main Work Type Scheme';

  if (!schemesCache) schemesCache = {};

  if (!schemesCache.workflow) {
    const wfResp = await api.asApp().requestJira(route`/rest/api/3/workflowscheme`);
    const wfList = await wfResp.json();
    schemesCache.workflow = wfList.values?.find(s => s.name === WORKFLOW_SCHEME_NAME);
  }
  if (!schemesCache.screen) {
    const screenResp = await api.asApp().requestJira(route`/rest/api/3/issuetypescreenscheme`);
    const screenList = await screenResp.json();
    schemesCache.screen = screenList.values?.find(s => s.name === SCREEN_SCHEME_NAME);
  }
  if (!schemesCache.workType) {
    const wtResp = await api.asApp().requestJira(route`/rest/api/3/issuetypescheme`);
    const wtList = await wtResp.json();
    schemesCache.workType = wtList.values?.find(s => s.name === WORK_TYPE_SCHEME_NAME);
  }

  const promises = [];
  if (schemesCache.workflow) promises.push(api.asApp().requestJira(route`/rest/api/3/workflowscheme/project`, { method: 'PUT', headers:{'Accept':'application/json','Content-Type':'application/json'}, body: JSON.stringify({workflowSchemeId: schemesCache.workflow.id, projectId}) }));
  if (schemesCache.screen) promises.push(api.asApp().requestJira(route`/rest/api/3/issuetypescreenscheme/project`, { method: 'PUT', headers:{'Accept':'application/json','Content-Type':'application/json'}, body: JSON.stringify({issueTypeScreenSchemeId: schemesCache.screen.id, projectId}) }));
  if (schemesCache.workType) promises.push(api.asApp().requestJira(route`/rest/api/3/issuetypescheme/project`, { method: 'PUT', headers:{'Accept':'application/json','Content-Type':'application/json'}, body: JSON.stringify({issueTypeSchemeId: schemesCache.workType.id, projectId}) }));

  await Promise.allSettled(promises);
}
