import { storage } from '@forge/api';


export async function getPhases() {

    return await storage.get('PROJECT-PHASES') || [];
}


export async function savePhases(newPhases) {
    
    await storage.set('PROJECT-PHASES', newPhases);
}