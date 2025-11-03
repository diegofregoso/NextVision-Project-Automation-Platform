import React, { useState, useEffect, useRef } from 'react';
import { invoke } from '@forge/bridge';

function PhasesManager() {
    const [phases, setPhases] = useState(null);
    const [formState, setFormState] = useState({ name: '', description: '', order: '' });
    const [errors, setErrors] = useState({});
    const [editingId, setEditingId] = useState(null); 
    const formRef = useRef(null);

    useEffect(() => {
        invoke('getPhases-function').then(setPhases);
    }, []);

    const handleInputChange = (e) => {
        const { name, value } = e.target;
        setFormState(prevState => ({ ...prevState, [name]: value }));
    };
    
    const validateForm = (idToIgnore = null) => {
        const newErrors = {};
        const currentOrder = parseInt(formState.order, 10);
        const currentName = formState.name.trim().toLowerCase();

        if (!formState.name) newErrors.name = "Phase name is required";
        if (!formState.order) newErrors.order = "Order is required";

        if (formState.name && phases.some(p => p.name.toLowerCase() === currentName && p.id !== idToIgnore)) {
            newErrors.name = "This phase name already exists";
        }
        if (formState.order && phases.some(p => p.order === currentOrder && p.id !== idToIgnore)) {
            newErrors.order = "This order number is already in use";
        }
        
        return newErrors;
    };
    
    const handleCancelEdit = () => {
        setEditingId(null);
        setFormState({ name: '', description: '', order: '' });
        setErrors({});
    };

    const handleFormSubmit = async (e) => {
        e.preventDefault();
        
        if (editingId) {
            const originalPhase = phases.find(p => p.id === editingId);
            const isUnchanged = originalPhase.name === formState.name &&
                                originalPhase.description === formState.description &&
                                originalPhase.order.toString() === formState.order;
            if (isUnchanged) {
                handleCancelEdit();
                return;
            }
        }

        const formErrors = validateForm(editingId);
        if (Object.keys(formErrors).length > 0) {
            setErrors(formErrors);
            return;
        }

        let updatedPhases;

        if (editingId) {
            updatedPhases = phases.map(p => 
                p.id === editingId 
                    ? { ...p, ...formState, order: parseInt(formState.order, 10) } 
                    : p
            );
        } else {
            const newPhase = {
                id: Date.now().toString(),
                name: formState.name.trim(),
                description: formState.description.trim() || '',
                order: parseInt(formState.order, 10)
            };
            updatedPhases = [...(phases || []), newPhase];
        }

        await invoke('savePhases-function', { newPhases: updatedPhases });
        setPhases(updatedPhases);
        handleCancelEdit();
    };

    const handleEdit = (phase) => {
        setEditingId(phase.id);
        setFormState({
            name: phase.name,
            description: phase.description,
            order: phase.order.toString()
        });
        formRef.current.scrollIntoView({ behavior: 'smooth' });
    };

    const handleDelete = async (phaseToDelete) => {
        if (window.confirm(`Are you sure you want to delete the phase "${phaseToDelete.name}"?`)) {
            const updatedPhases = phases.filter(p => p.id !== phaseToDelete.id);
            await invoke('savePhases-function', { newPhases: updatedPhases });
            setPhases(updatedPhases);
        }
    };

    if (phases === null) {
        return <div>Loading phases...</div>;
    }

    return (
        <div>
            <div className="content-box" ref={formRef}>
                <form onSubmit={handleFormSubmit}>
                    <h4>{editingId ? 'Edit phase' : 'Add new phase'}</h4>
                    <div>
                        <label className="label">Phase name<span className="required">*</span></label>
                        <input type="text" name="name" value={formState.name} onChange={handleInputChange} />
                        {errors.name && <div className="error-message">{errors.name}</div>}
                    </div>
                    <div>
                        <label className="label">Description</label>
                        <input type="text" name="description" value={formState.description} onChange={handleInputChange} />
                    </div>
                    <div>
                        <label className="label">Order<span className="required">*</span></label>
                        <input type="number" name="order" value={formState.order} onChange={handleInputChange} />
                        {errors.order && <div className="error-message">{errors.order}</div>}
                    </div>
                    <br/>
                    <button type="submit" className="btn-primary">{editingId ? 'Update phase' : 'Save phase'}</button>
                    
                    {editingId && (
                        <button type="button" onClick={handleCancelEdit} className="btn-secondary" style={{marginLeft: '8px'}}>
                            Cancel
                        </button>
                    )}
                </form>
            </div>
            <div className="content-box">
                <h4>Preset phases</h4>
                {phases.length > 0 ? (
                    <ul>
                        {[...phases].sort((a, b) => a.order - b.order).map(phase => 
                            <li key={phase.id} style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
                                <span>{phase.order}. {phase.name}{phase.description && ` - ${phase.description}`}</span>
                                
                                <div>
                                    <button onClick={() => handleEdit(phase)} className="btn-primary btn-small" style={{margin: '4px'}}>Edit</button>
                                    <button onClick={() => handleDelete(phase)} className="btn-danger btn-small" style={{margin: '4px'}}>Delete</button>
                                </div>
                            </li>
                        )}
                    </ul>
                ) : (
                    <p>No phases have been defined yet</p>
                )}
            </div>
        </div>
    );
}
export default PhasesManager;