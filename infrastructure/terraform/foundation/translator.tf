variable "enable_translator" {
  type        = bool
  default     = false
  description = "Create only the free global Translator account. No paid fallback."
}

resource "azurerm_cognitive_account" "translator" {
  count               = var.enable_translator ? 1 : 0
  name                = "${local.prefix}-translator"
  resource_group_name = azurerm_resource_group.app.name
  location            = "global"
  kind                = "TextTranslation"
  sku_name            = "F0"
  tags                = local.tags

  lifecycle {
    precondition {
      condition     = var.enable_key_vault
      error_message = "Translator requires the existing Key Vault for runtime credentials."
    }
  }
}
