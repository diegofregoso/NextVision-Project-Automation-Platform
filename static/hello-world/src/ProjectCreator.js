import React, { useState, useEffect } from 'react';
import { invoke, router } from '@forge/bridge';

function ProjectCreator() {
  const [projectKey, setProjectKey] = useState('');
  const [projectName, setProjectName] = useState('');
  const [projectBudget, setProjectBudget] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [availablePhases, setAvailablePhases] = useState([]);
  const [selectedPhases, setSelectedPhases] = useState([]);
  const [projectUrl, setProjectUrl] = useState('');
  const [step, setStep] = useState(0);
  const [statusMessage, setStatusMessage] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);

  const loadPhases = async () => {
    try {
      const phases = await invoke('getPhases-function');
      setAvailablePhases(phases || []);
    } catch (err) {
      setAvailablePhases([]);
    }
  };

  useEffect(() => {
    loadPhases();
  }, []);

  const handlePhaseToggle = (phaseId) => {
    const exists = selectedPhases.find(p => p.id === phaseId);
    if (exists) {
      setSelectedPhases(prev => prev.filter(p => p.id !== phaseId));
    } else {
      const phase = availablePhases.find(p => p.id === phaseId);
      setSelectedPhases(prev => [...prev, { ...phase, percentage: phase.percentage || 0 }]);
    }
  };

  const handlePhasePercentageChange = (phaseId, value) => {
    const percentage = Math.min(100, Math.max(0, parseInt(value || 0, 10)));
    setSelectedPhases(prev =>
      prev.map(p => (p.id === phaseId ? { ...p, percentage } : p))
    );
  };

  const calculateTotalPercentage = () => {
    return selectedPhases.reduce((sum, p) => sum + (p.percentage || 0), 0);
  };

  const handleStep5 = async () => {
    if (calculateTotalPercentage() !== 100) {
      setStatusMessage('Phase percentages must sum to 100% before creating epics');
      return;
    }

    setIsProcessing(true);
    setStatusMessage('');

    try {
      const response = await invoke('processStep5-function', {
        projectKey,
        phases: selectedPhases
      });

      if (response.success) {
        setStep(5);
        setStatusMessage('Step 5 completed successfully');
        const baseRes = await invoke('getBaseUrlFunction');
        if (baseRes.success) {
          const url = `${baseRes.baseUrl}/jira/software/c/projects/${projectKey}/summary`;
          setProjectUrl(url);
          router.open(url);
        }
      } else {
        setStatusMessage(`Error: ${response.error || 'Failed to create epics'}`);
      }
    } catch (err) {
      setStatusMessage(`Error: ${err.message}`);
    } finally {
      setIsProcessing(false);
    }
  };

  const totalSteps = 5;

  const handleStep = async (stepNumber) => {
    setStatusMessage('');

    if (stepNumber === 1 && (!projectKey || !projectName)) {
      setStatusMessage('Project key and name are required');
      return;
    }

    if (stepNumber === 4) {
      if (!projectBudget || !startDate || !endDate) {
        setStatusMessage('Project budget, start date and end date are required');
        return;
      }
      if (new Date(endDate) <= new Date(startDate)) {
        setStatusMessage('End date must be later than start date');
        return;
      }
    }

    setIsProcessing(true);
    try {
      if (stepNumber === 1) {
        await invoke('saveProjectJob-function', { projectKey, projectName });
      }
      if (stepNumber === 4) {
        await invoke('saveProjectJob-function', {
          projectKey,
          projectName,
          projectBudget,
          startDate,
          endDate
        });
      }

      const res = await invoke('processStep-function', { projectKey, step: stepNumber });
      if (res.success) {
        setStep(stepNumber);
        setStatusMessage(`Step ${stepNumber} completed successfully`);
      } else {
        setStatusMessage(`Error: ${res.error}`);
      }
    } catch (err) {
      setStatusMessage(`Error: ${err.message}`);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleProjectKeyChange = (e) => {
    const value = e.target.value.toUpperCase().replace(/\s/g, '');
    setProjectKey(value);
  };

  return (
    <div className="app-container-project-creator">
      <h3>Create new project</h3>

      <div className="project-grid">
        <div className="project-col-left">
          <div className="content-box">
            <h4>Project fields</h4>

            <label className="label">Project name<span className="required">*</span></label>
            <input
              placeholder="Project name"
              value={projectName}
              onChange={e => setProjectName(e.target.value)}
            />

            <label className="label">Project key<span className="required">*</span></label>
            <input
              placeholder="Project key"
              value={projectKey}
              onChange={handleProjectKeyChange}
            />

            <label className="label">Project budget<span className="required">*</span></label>
            <input
              type="number"
              placeholder="Project budget"
              value={projectBudget}
              onChange={e => setProjectBudget(e.target.value)}
            />

            <label className="label">Start date<span className="required">*</span></label>
            <input
              type="date"
              value={startDate}
              onChange={e => setStartDate(e.target.value)}
            />

            <label className="label">End date<span className="required">*</span></label>
            <input
              type="date"
              value={endDate}
              onChange={e => setEndDate(e.target.value)}
            />
          </div>

          <div className="content-box">
            <h4>Actions</h4>

            <div className="buttons-row">
              <button
                onClick={() => handleStep(1)}
                disabled={isProcessing || step !== 0 || !projectKey || !projectName}
                className="step-button"
              >
                Step 1: Create project
              </button>

              <button
                onClick={() => handleStep(2)}
                disabled={isProcessing || step !== 1}
                className="step-button"
              >
                Step 2: Associate custom fields
              </button>

              <button
                onClick={() => handleStep(3)}
                disabled={isProcessing || step !== 2}
                className="step-button"
              >
                Step 3: Associate schemes
              </button>

              <button
                onClick={() => handleStep(4)}
                disabled={isProcessing || step !== 3 || !projectBudget || !startDate || !endDate}
                className="step-button"
              >
                Step 4: Create initiative & project
              </button>

              <button
                onClick={handleStep5}
                disabled={isProcessing || step !== 4 || selectedPhases.length === 0 || calculateTotalPercentage() !== 100}
                className="step-button"
                style={{ marginTop: '8px' }}
              >
                Step 5: Create epics
              </button>
            </div>

            {statusMessage && (
              <div
                className="status-message"
                style={{
                  color: statusMessage.includes('completed') ? '#0052CC' : '#DE350B'
                }}
              >
                {statusMessage}
              </div>
            )}
          </div>

          <div className="content-box">
            <h4>Progress</h4>
            <div className="progress-container">
              <div
                className="progress-fill"
                style={{ width: `${Math.round((step / totalSteps) * 100)}%` }}
              />
            </div>
            <p style={{ marginTop: '8px', fontSize: '13px' }}>
              Step {step} of {totalSteps}
            </p>

            {projectUrl && (
              <div style={{ marginTop: '8px' }}>
                <button
                  type="button"
                  onClick={() => router.open(projectUrl)}
                  className="open-project-button"
                >
                  Open project in Jira
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="project-col-right">
          <div className="content-box">
            <h4>Project phases</h4>

            <div
              style={{
                marginBottom: '10px',
                fontWeight: 400,
                color: calculateTotalPercentage() === 100 ? '#36B37E' : '#DE350B'
              }}
            >
              Total: {calculateTotalPercentage()}%
            </div>

            {availablePhases.length === 0 ? (
              <p>No phases available</p>
            ) : (
              <div className="phases-list">
                {availablePhases.map((phase) => {
                  const isSelected = selectedPhases.some(p => p.id === phase.id);
                  const currentPhase = selectedPhases.find(p => p.id === phase.id);
                  return (
                    <div key={phase.id} className="phase-item">
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handlePhaseToggle(phase.id)}
                        />
                        <div>
                          <div style={{ fontSize: '14px' }}>{phase.name}</div>
                          {phase.description && (
                            <div style={{ fontSize: '12px', color: '#6B778C' }}>
                              {phase.description}
                            </div>
                          )}
                        </div>
                      </div>
                      {isSelected && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <input
                            type="number"
                            min="0"
                            max="100"
                            value={currentPhase?.percentage || 0}
                            onChange={e =>
                              handlePhasePercentageChange(phase.id, e.target.value)
                            }
                            style={{ width: '70px' }}
                          />
                          <span>%</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="content-box">
            <h4>Help & tips</h4>

            <div style={{ fontSize: '13px', color: '#6B778C', margin: 0, display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <div>
                Step 1 - Enter project name and project key to enable project creation
              </div>
              <div>
                Step 4 - Add project budget, start date, and end date. The end date must be after the start date
              </div>
              <div>
                Step 5 - Select phases and set percentages that add up to 100% to enable epic creation
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default ProjectCreator;