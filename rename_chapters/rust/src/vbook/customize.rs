use std::collections::BTreeMap;
use std::path::{Component, Path};

use serde::Serialize;
use serde_json::Value;

use crate::CoreError;

use super::runner::{VBookRunnerService, VBookScriptExecutor, unwrap_vbook_response};

#[derive(Clone, Serialize)]
pub struct ExtensionAction {
    pub key: String,
    pub name: String,
    pub description: String,
    #[serde(skip)]
    script: String,
}

fn parse_action(key: String, value: &Value) -> Option<ExtensionAction> {
    let script = value.get("script")?.as_str()?.trim();
    if !script.ends_with(".js")
        || script.contains(['\\', ':'])
        || !Path::new(script)
            .components()
            .all(|part| matches!(part, Component::Normal(_)))
    {
        return None;
    }
    let name = value["name"]
        .as_str()
        .filter(|name| !name.trim().is_empty())
        .unwrap_or(&key)
        .to_owned();
    Some(ExtensionAction {
        key,
        name,
        description: value["description"].as_str().unwrap_or_default().to_owned(),
        script: script.to_owned(),
    })
}

#[derive(Serialize)]
pub struct ExtensionActions {
    pub actions: Vec<ExtensionAction>,
    pub warning: Option<String>,
}

impl VBookRunnerService<'_> {
    pub fn dynamic_settings(
        &self,
        id: &str,
        changes: BTreeMap<String, Value>,
        executor: &mut dyn VBookScriptExecutor,
    ) -> Result<BTreeMap<String, Value>, CoreError> {
        let mut extension = self.extension(id)?;
        if !extension.scripts.contains_key("config") {
            return Ok(BTreeMap::new());
        }
        extension.dynamic_config.extend(changes);
        let result = self.run_for_extension(&extension, "config", &[], executor)?;
        let (data, _) = unwrap_vbook_response(&result)?;
        if data.is_null() {
            return Ok(BTreeMap::new());
        }
        Ok(serde_json::from_value(data)?)
    }

    pub fn extension_actions(
        &self,
        id: &str,
        executor: &mut dyn VBookScriptExecutor,
    ) -> Result<ExtensionActions, CoreError> {
        let extension = self.extension(id)?;
        let mut actions = extension.actions.clone();
        let mut warning = None;
        if extension.scripts.contains_key("action") {
            let dynamic = self
                .run_for_extension(&extension, "action", &[], executor)
                .and_then(|result| {
                    let (data, _) = unwrap_vbook_response(&result)?;
                    if data.is_null() {
                        return Ok(BTreeMap::new());
                    }
                    serde_json::from_value::<BTreeMap<String, Value>>(data).map_err(Into::into)
                });
            match dynamic {
                Ok(rows) => actions.extend(rows),
                Err(error) => warning = Some(error.to_string()),
            }
        }
        let actions = actions
            .into_iter()
            .filter_map(|(key, value)| parse_action(key, &value))
            .collect();
        Ok(ExtensionActions { actions, warning })
    }

    pub fn run_extension_action(
        &self,
        id: &str,
        key: &str,
        executor: &mut dyn VBookScriptExecutor,
    ) -> Result<String, CoreError> {
        let action = self
            .extension_actions(id, executor)?
            .actions
            .into_iter()
            .find(|action| action.key == key)
            .ok_or("Thao tác của nguồn không còn khả dụng.")?;
        let (_, raw) = self.exec_for(id, &action.script, &[], executor)?;
        let (data, _) = unwrap_vbook_response(&raw)?;
        Ok(data.as_str().unwrap_or_default().to_owned())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn restricts_actions_to_javascript_files_inside_source() {
        let test = |script| parse_action("test".into(), &serde_json::json!({ "script": script }));
        assert!(test("nested/update.js").is_some());
        for unsafe_path in [
            "../private.js",
            "/tmp/file.js",
            "other/../file.js",
            r"src\file.js",
            "D:/file.js",
            "read.txt",
        ] {
            assert!(test(unsafe_path).is_none());
        }
    }
}
