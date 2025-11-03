import api, { route } from "@forge/api";
import { parseISO, format } from "date-fns";
import { countBusinessDays, addBusinessDays } from "./dateCalculator.js";

export async function storyDateHandler(event) {
  const issue = event.issue;
  if (!issue || !["Story", "Task", "Bug"].includes(issue.fields.issuetype.name)) {
    console.log("Not a Story/Task/Bug, ignoring.");
    return;
  }

  const projectKey = issue.fields.project.key;
  console.log(`Trigger fired: scanning all Epics for story updates in project ${projectKey}...`);

  try {
    const searchEpicsResp = await api.asApp().requestJira(
      route`/rest/api/3/search/jql`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jql: `project = ${projectKey} AND issuetype = Epic`,
          fields: ["customfield_10015", "duedate", "summary"],
          maxResults: 50
        })
      }
    );
    
    if (!searchEpicsResp.ok) {
      throw new Error(`Failed to search epics: ${searchEpicsResp.status}`);
    }

    const searchData = await searchEpicsResp.json();
    const epics = searchData.issues || [];
    console.log(`Found ${epics.length} Epics in project ${projectKey}`);

    for (const epic of epics) {
      const epicKey = epic.key;
      const epicName = epic.fields.summary;
      const epicStart = epic.fields.customfield_10015;
      const epicDue = epic.fields.duedate;

      console.log(`Processing Epic: ${epicKey} - ${epicName}`);

      if (!epicStart || !epicDue) {
        console.log(`Skipping: Missing start or due date`);
        continue;
      }

      const childSearchResp = await api.asApp().requestJira(
        route`/rest/api/3/search/jql`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jql: `("Epic Link" = ${epicKey} OR parent = ${epicKey}) AND issuetype in (Story, Task, Bug)`,
            fields: ["key", "issuetype", "summary", "created"],
            maxResults: 100
          })
        }
      );

      if (!childSearchResp.ok) {
        console.error(`Failed to search children for ${epicKey}`);
        continue;
      }

      const childData = await childSearchResp.json();
      let children = childData.issues || [];

      console.log(`Found ${children.length} children`);

      if (children.length === 0) {
        continue;
      }

      children.sort((a, b) => new Date(a.fields.created) - new Date(b.fields.created));
      
      console.log(`Children sorted by creation date (oldest first):`);
      children.forEach((child, index) => {
        console.log(`  ${index + 1}. ${child.key} - created: ${child.fields.created}`);
      });

      await assignDatesToChildren(epic, children);
    }

    console.log("All Epics processed successfully.");

  } catch (error) {
    console.error("Error in storyDateHandler:", error);
  }
}

async function assignDatesToChildren(epic, children) {
  const epicKey = epic.key;
  const epicStart = epic.fields.customfield_10015;
  const epicDue = epic.fields.duedate;

  const start = parseISO(epicStart);
  const end = parseISO(epicDue);
  const totalBusinessDays = countBusinessDays(start, end);
  const daysPerChild = Math.max(1, Math.floor(totalBusinessDays / children.length));

  console.log(`Epic dates: ${epicStart} to ${epicDue} (${totalBusinessDays} business days)`);
  console.log(`Assigning ${daysPerChild} days per child`);

  let currentStart = new Date(start);
  let successCount = 0;

  for (const child of children) {
    const childKey = child.key;
    const childType = child.fields.issuetype.name;

    const childEnd = addBusinessDays(currentStart, daysPerChild - 1);
    const finalEnd = childEnd > end ? new Date(end) : childEnd;

    console.log(`Assigning to ${childKey} (${childType}): ${format(currentStart, "yyyy-MM-dd")} -> ${format(finalEnd, "yyyy-MM-dd")}`);

    try {
      const updateResponse = await api.asApp().requestJira(
        route`/rest/api/3/issue/${childKey}`, {
          method: "PUT",
          headers: {
            "Accept": "application/json",
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            fields: {
              customfield_10015: format(currentStart, "yyyy-MM-dd"),
              duedate: format(finalEnd, "yyyy-MM-dd")
            }
          })
        }
      );

      if (updateResponse.ok) {
        console.log(`Successfully updated ${childKey}`);
        successCount++;
      } else {
        console.error(`Failed to update ${childKey}: ${updateResponse.status}`);
      }
    } catch (updateError) {
      console.error(`Error updating ${childKey}:`, updateError.message);
    }

    currentStart = addBusinessDays(finalEnd, 1);
    if (currentStart > end) currentStart = new Date(end);
  }

  console.log(`Epic ${epicKey}: ${successCount}/${children.length} children updated successfully`);
}