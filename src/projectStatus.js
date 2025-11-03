import { storage } from '@forge/api';


export async function quickSetStatus(projectKey, step, message, isError = false) {
  try {
    const status = {
      step,
      message,
      completed: step === 4 && !isError, 
      timestamp: new Date().toISOString(),
      isError
    };
    
   
    await Promise.race([
      storage.set(`projectStatus:${projectKey}`, status),
      new Promise((resolve) => setTimeout(resolve, 1500))
    ]);
    
    console.log(`Status updated ${projectKey}: Step ${step} - ${message}`);
  } catch (err) {
    console.error(`Error updating status for ${projectKey}:`, err.message);
  }
}


export async function getProjectStatus(projectKey) {
  try {
    
    const finalStatus = await Promise.race([
      storage.get(`projectStatus:${projectKey}`),
      new Promise((resolve) => setTimeout(() => resolve(null), 2000))
    ]);
    
    if (finalStatus) {
      return finalStatus;
    }

    
    const currentStep = await Promise.race([
      storage.get(`projectStep:${projectKey}`),
      new Promise((resolve) => setTimeout(() => resolve(null), 1500))
    ]);
    
    if (currentStep === undefined || currentStep === null) {
      return null;
    }

    
    let message = 'Project creation in progress...';
    switch(currentStep) {
      case 1:
        message = 'Configuring project fields and schemes...';
        break;
      case 2:
        message = 'Creating epics...';
        break;
      case 3:
        message = 'Finalizing project...';
        break;
    }

    return {
      step: currentStep,
      message,
      completed: false,
      timestamp: new Date().toISOString()
    };
  } catch (err) {
    console.error(`Error getting status for ${projectKey}:`, err);
    return null;
  }
}


export async function checkAndResumePendingProjects() {
  try {
    console.log('Checking for pending projects...');
    
    
    const allKeysResult = await storage.query().limit(100).getMany();
    const allKeys = allKeysResult.results || allKeysResult || [];
    
    const pendingProjects = [];
    
    
    for (const keyObj of allKeys) {
      if (keyObj.key && keyObj.key.startsWith('projectStep:')) {
        const projectKey = keyObj.key.replace('projectStep:', '');
        
        try {
          const step = await storage.get(keyObj.key);
          const projectData = await storage.get(`projectJob:${projectKey}`);
          
          
          if (step && step < 4 && step > 0 && projectData) {
            pendingProjects.push({ 
              projectKey, 
              step, 
              ...projectData 
            });
          }
        } catch (err) {
          console.warn(`Error processing project ${projectKey}:`, err.message);
        }
      }
    }
    
    console.log(`Found ${pendingProjects.length} pending projects`);
    return pendingProjects;
    
  } catch (error) {
    console.error('Error checking pending projects:', error);
    return [];
  }
}


export async function checkSystemHealth() {
  try {
    const testKey = 'health-check-' + Date.now();
    await storage.set(testKey, { timestamp: new Date().toISOString() });
    await storage.delete(testKey);
    
    return { 
      healthy: true, 
      storage: 'working',
      timestamp: new Date().toISOString()
    };
  } catch (error) {
    console.error('System health check failed:', error);
    return { 
      healthy: false, 
      storage: 'error',
      error: error.message,
      timestamp: new Date().toISOString()
    };
  }
}