import { useEffect, useState } from "react";
import { Plus, Trash2, FileText, Calendar, User, Package, Loader2, Pencil, History } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle
} from "@/components/ui/sheet";
import { useToast } from "@/hooks/use-toast";

type UnitType = "" | "sqft" | "feet" | "meter";

interface LineItem {
  id: string;
  name: string;
  quantity: string;
  unit: UnitType;
  rate: string;
  days: string;
}

interface InvoiceDraft {
  invoiceNumber: string;
  recipientName: string;
  recipientAddress: string;
  recipientGst: string;
  invoiceDate: string;
  jobDescription: string;
  items: LineItem[];
}

interface SavedInvoice extends InvoiceDraft {
  id: string;
  updatedAt: string;
}

const DRAFT_STORAGE_KEY = "invoice-app-current-draft";
const ACTIVE_INVOICE_STORAGE_KEY = "invoice-app-active-invoice";
const HISTORY_STORAGE_KEY = "invoice-app-recent-invoices";
const MAX_RECENT_INVOICES = 10;
const createEmptyItem = (): LineItem => ({
  id: Date.now().toString(),
  name: "",
  quantity: "",
  unit: "",
  rate: "",
  days: "1"
});
const createEmptyDraft = (): InvoiceDraft => ({
  invoiceNumber: "",
  recipientName: "",
  recipientAddress: "",
  recipientGst: "",
  invoiceDate: "",
  jobDescription: "",
  items: [createEmptyItem()]
});

const isDraft = (value: unknown): value is InvoiceDraft => {
  if (!value || typeof value !== "object") return false;

  const draft = value as Partial<InvoiceDraft>;
  return (
    typeof draft.invoiceNumber === "string" &&
    typeof draft.recipientName === "string" &&
    typeof draft.recipientAddress === "string" &&
    typeof draft.recipientGst === "string" &&
    typeof draft.invoiceDate === "string" &&
    typeof draft.jobDescription === "string" &&
    Array.isArray(draft.items) &&
    draft.items.length > 0 &&
    draft.items.every((item) =>
      item &&
      typeof item === "object" &&
      typeof item.id === "string" &&
      typeof item.name === "string" &&
      typeof item.quantity === "string" &&
      ["", "sqft", "feet", "meter"].includes(item.unit) &&
      typeof item.rate === "string" &&
      typeof item.days === "string"
    )
  );
};

const readDraft = (): InvoiceDraft => {
  try {
    const stored = localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!stored) return createEmptyDraft();

    const parsed: unknown = JSON.parse(stored);
    return isDraft(parsed) ? parsed : createEmptyDraft();
  } catch (error) {
    console.warn("Could not restore the invoice draft.", error);
    return createEmptyDraft();
  }
};

const readHistory = (): SavedInvoice[] => {
  try {
    const stored = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!stored) return [];

    const parsed: unknown = JSON.parse(stored);
    if (!Array.isArray(parsed)) return [];

    return parsed.filter((invoice): invoice is SavedInvoice =>
      isDraft(invoice) &&
      typeof invoice.id === "string" &&
      typeof invoice.updatedAt === "string"
    ).slice(0, MAX_RECENT_INVOICES);
  } catch (error) {
    console.warn("Could not load recent invoices.", error);
    return [];
  }
};

const readActiveInvoiceId = (): string | null => {
  try {
    return localStorage.getItem(ACTIVE_INVOICE_STORAGE_KEY);
  } catch (error) {
    console.warn("Could not restore the invoice being edited.", error);
    return null;
  }
};

// API Configuration
const API_ENDPOINT = "https://makvdn2awf.execute-api.us-east-1.amazonaws.com/default/invoice-generator";
const API_KEY = ""; // Add your API key here if using API key authentication

export const InvoiceForm = () => {
  const [initialDraft] = useState(readDraft);
  const [invoiceNumber, setInvoiceNumber] = useState(initialDraft.invoiceNumber);
  const [recipientName, setRecipientName] = useState(initialDraft.recipientName);
  const [recipientAddress, setRecipientAddress] = useState(initialDraft.recipientAddress);
  const [recipientGst, setRecipientGst] = useState(initialDraft.recipientGst);
  const [invoiceDate, setInvoiceDate] = useState(initialDraft.invoiceDate);
  const [jobDescription, setJobDescription] = useState(initialDraft.jobDescription);
  const [items, setItems] = useState<LineItem[]>(initialDraft.items);
  const [recentInvoices, setRecentInvoices] = useState<SavedInvoice[]>(readHistory);
  const [editingInvoiceId, setEditingInvoiceId] = useState<string | null>(readActiveInvoiceId);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const { toast } = useToast();

  const currentDraft: InvoiceDraft = {
    invoiceNumber,
    recipientName,
    recipientAddress,
    recipientGst,
    invoiceDate,
    jobDescription,
    items
  };

  useEffect(() => {
    const draft: InvoiceDraft = {
      invoiceNumber,
      recipientName,
      recipientAddress,
      recipientGst,
      invoiceDate,
      jobDescription,
      items
    };

    try {
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
      if (editingInvoiceId) {
        localStorage.setItem(ACTIVE_INVOICE_STORAGE_KEY, editingInvoiceId);
      } else {
        localStorage.removeItem(ACTIVE_INVOICE_STORAGE_KEY);
      }
    } catch (error) {
      console.error("Could not save the invoice draft.", error);
    }
  }, [
    invoiceNumber,
    recipientName,
    recipientAddress,
    recipientGst,
    invoiceDate,
    jobDescription,
    items,
    editingInvoiceId
  ]);

  const addItem = () => {
    setItems([...items, createEmptyItem()]);
  };

  const removeItem = (id: string) => {
    if (items.length > 1) {
      setItems(items.filter(item => item.id !== id));
    }
  };

  const updateItem = (id: string, field: keyof LineItem, value: string) => {
    setItems(items.map(item => 
      item.id === id ? { ...item, [field]: value } : item
    ));
  };

  const calculateItemTotal = (item: LineItem) => {
    const qty = parseFloat(item.quantity) || 0;
    const rate = parseFloat(item.rate) || 0;
    const days = parseFloat(item.days) || 1;
    return qty * rate * days;
  };

  const calculateSubtotal = () => {
    return items.reduce((sum, item) => sum + calculateItemTotal(item), 0);
  };

  const subtotal = calculateSubtotal();
  const cgst = subtotal * 0.09;
  const sgst = subtotal * 0.09;
  const total = subtotal + cgst + sgst;

  const formatDate = (dateString: string) => {
    if (!dateString) return "";
    const date = new Date(dateString);
    const day = date.getDate();
    const month = date.toLocaleString('en-US', { month: 'short' });
    const year = date.getFullYear();
    return `${day.toString().padStart(2, '0')}-${month}-${year}`;
  };

  const saveRecentInvoice = () => {
    const id = editingInvoiceId || Date.now().toString();
    const savedInvoice: SavedInvoice = {
      id,
      updatedAt: new Date().toISOString(),
      ...currentDraft
    };
    const updatedInvoices = [
      savedInvoice,
      ...recentInvoices.filter((invoice) => invoice.id !== id)
    ].slice(0, MAX_RECENT_INVOICES);

    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(updatedInvoices));
      setRecentInvoices(updatedInvoices);
      return true;
    } catch (error) {
      console.error("Could not save this invoice for later editing.", error);
      return false;
    }
  };

  const editInvoice = (invoice: SavedInvoice) => {
    setInvoiceNumber(invoice.invoiceNumber);
    setRecipientName(invoice.recipientName);
    setRecipientAddress(invoice.recipientAddress);
    setRecipientGst(invoice.recipientGst);
    setInvoiceDate(invoice.invoiceDate);
    setJobDescription(invoice.jobDescription);
    setItems(invoice.items);
    setEditingInvoiceId(invoice.id);
    setIsHistoryOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const startNewInvoice = () => {
    setInvoiceNumber("");
    setRecipientName("");
    setRecipientAddress("");
    setRecipientGst("");
    setInvoiceDate("");
    setJobDescription("");
    setItems([createEmptyItem()]);
    setEditingInvoiceId(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const generateInvoice = async () => {
    // Validation
    if (!invoiceNumber) {
      toast({
        title: "Missing Information",
        description: "Please enter an invoice number",
        variant: "destructive"
      });
      return;
    }
    
    if (!invoiceDate) {
      toast({
        title: "Missing Information",
        description: "Please select an invoice date",
        variant: "destructive"
      });
      return;
    }

    if (!recipientName) {
      toast({
        title: "Missing Information",
        description: "Please enter recipient name",
        variant: "destructive"
      });
      return;
    }

    if (items.length === 0 || !items[0].name) {
      toast({
        title: "Missing Information",
        description: "Please add at least one item",
        variant: "destructive"
      });
      return;
    }

    setIsGenerating(true);

    try {
      // Combine recipient fields into the format expected by backend
      const recipientParts = [];
      if (recipientName) recipientParts.push(recipientName);
      if (recipientAddress) recipientParts.push(recipientAddress);
      if (recipientGst) recipientParts.push(`GST NO: ${recipientGst}`);
      const recipient = recipientParts.join('\n');

      // Prepare invoice data
      const invoiceData = {
        invoice_no: invoiceNumber,
        invoice_date: formatDate(invoiceDate),
        to: recipient,
        job_description: jobDescription || "",
        items: items.map(item => ({
          name: item.name,
          hsn: "997329", // Default HSN code
          qty: parseInt(item.quantity) || 0,
          unit: item.unit || "", // Include unit field
          rate: item.rate,
          days: parseInt(item.days) || 1, // Include days field
          amount: calculateItemTotal(item).toString()
        })),
        taxable_amount: subtotal.toString(),
        cgst: cgst.toFixed(2),
        sgst: sgst.toFixed(2),
        total: total.toFixed(2)
      };

      // Prepare headers
      const headers: Record<string, string> = {
        "Content-Type": "application/json"
      };

      // Add API key if configured
      if (API_KEY) {
        headers["x-api-key"] = API_KEY;
      }

      // Call API
      const response = await fetch(API_ENDPOINT, {
        method: "POST",
        headers: headers,
        body: JSON.stringify(invoiceData)
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`API Error: ${response.status} - ${errorText}`);
      }

      // Check if response is PDF or JSON
      const contentType = response.headers.get("content-type");
      let blob: Blob;

      if (contentType && contentType.includes("application/pdf")) {
        // Direct PDF response
        blob = await response.blob();
      } else {
        // JSON response with base64 encoded PDF
        const result = await response.json();
        const base64Data = result.body;
        const binaryString = atob(base64Data);
        const bytes = new Uint8Array(binaryString.length);
        for (let i = 0; i < binaryString.length; i++) {
          bytes[i] = binaryString.charCodeAt(i);
        }
        blob = new Blob([bytes], { type: "application/pdf" });
      }
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `invoice_${invoiceNumber}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);

      const savedForEditing = saveRecentInvoice();
      startNewInvoice();
      toast({
        title: "Success!",
        description: savedForEditing
          ? `Invoice ${invoiceNumber} has been downloaded and saved for editing on this device.`
          : `Invoice ${invoiceNumber} has been downloaded, but browser storage is unavailable.`,
      });

    } catch (error) {
      console.error("Error generating invoice:", error);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to generate invoice. Please try again.",
        variant: "destructive"
      });
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="min-h-screen bg-background pb-24">
      {/* Header */}
      <header className="sticky top-0 z-10 bg-background/80 backdrop-blur-lg border-b border-border px-4 py-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-foreground">
              {editingInvoiceId ? "Edit Invoice" : "New Invoice"}
            </h1>
            {editingInvoiceId && (
              <p className="text-sm text-muted-foreground">Make changes, then download again.</p>
            )}
          </div>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              className="h-12 px-3 text-base"
              onClick={() => setIsHistoryOpen(true)}
            >
              <History className="h-5 w-5" />
              History
            </Button>
            <Button type="button" variant="outline" className="h-12 px-3 text-base" onClick={startNewInvoice}>
              <Plus className="h-5 w-5" />
              New
            </Button>
          </div>
        </div>
      </header>

      <div className="px-4 py-6 space-y-6">
        {/* Invoice Details Section */}
        <section className="space-y-4">
          <div className="flex items-center gap-2 text-foreground">
            <FileText className="w-5 h-5 text-primary" />
            <h2 className="font-semibold">Invoice Details</h2>
          </div>
          
          <div className="bg-card rounded-2xl p-4 shadow-soft space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <Input 
                label="Invoice No."
                placeholder="INV-001"
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
              />
              <Input 
                label="Date"
                type="date"
                value={invoiceDate}
                onChange={(e) => setInvoiceDate(e.target.value)}
              />
            </div>
          </div>
        </section>

        {/* Recipient Section */}
        <section className="space-y-4">
          <div className="flex items-center gap-2 text-foreground">
            <User className="w-5 h-5 text-primary" />
            <h2 className="font-semibold">Bill To</h2>
          </div>
          
          <div className="bg-card rounded-2xl p-4 shadow-soft space-y-4">
            <Input 
              label="Recipient Name"
              placeholder="Enter recipient name..."
              value={recipientName}
              onChange={(e) => setRecipientName(e.target.value)}
            />
            <Textarea 
              label="Recipient Address"
              placeholder="Enter recipient address..."
              value={recipientAddress}
              onChange={(e) => setRecipientAddress(e.target.value)}
              className="min-h-[60px]"
            />
            <Input 
              label="Recipient GST No"
              placeholder="Enter GST number (e.g., 20RCHS01462GIDA)"
              value={recipientGst}
              onChange={(e) => setRecipientGst(e.target.value)}
            />
          </div>
        </section>

        {/* Job Description Section */}
        <section className="space-y-4">
          <div className="flex items-center gap-2 text-foreground">
            <Calendar className="w-5 h-5 text-primary" />
            <h2 className="font-semibold">Job Description</h2>
          </div>
          
          <div className="bg-card rounded-2xl p-4 shadow-soft">
            <Textarea 
              placeholder="Describe the work or services..."
              value={jobDescription}
              onChange={(e) => setJobDescription(e.target.value)}
              className="min-h-[80px]"
            />
          </div>
        </section>

        {/* Line Items Section */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-foreground">
              <Package className="w-5 h-5 text-primary" />
              <h2 className="font-semibold">Items</h2>
            </div>
            <span className="text-sm text-muted-foreground">{items.length} item{items.length !== 1 ? 's' : ''}</span>
          </div>
          
          <div className="space-y-3">
            {items.map((item, index) => (
              <div 
                key={item.id} 
                className="bg-card rounded-2xl p-4 shadow-soft space-y-3 relative overflow-hidden"
              >
                <div className="absolute top-0 left-0 w-1 h-full bg-primary rounded-l-2xl" />
                
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-medium text-muted-foreground bg-secondary px-2 py-1 rounded-full">
                    Item {index + 1}
                  </span>
                  {items.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeItem(item.id)}
                      className="flex h-11 w-11 items-center justify-center rounded-full text-destructive transition-colors hover:bg-destructive/10"
                      aria-label={`Remove item ${index + 1}`}
                    >
                      <Trash2 className="w-5 h-5" />
                    </button>
                  )}
                </div>

                <Input
                  label="Item Name"
                  placeholder="Item name or description"
                  value={item.name}
                  onChange={(e) => updateItem(item.id, "name", e.target.value)}
                />

                <div className="grid grid-cols-3 gap-2">
                  <Input
                    label="Quantity"
                    type="number"
                    min="0"
                    step="any"
                    placeholder="0"
                    value={item.quantity}
                    onChange={(e) => updateItem(item.id, "quantity", e.target.value)}
                  />
                  <Input
                    label="Rate (₹)"
                    type="number"
                    min="0"
                    step="any"
                    placeholder={item.unit ? `₹ / ${item.unit}` : "Rate (₹)"}
                    value={item.rate}
                    onChange={(e) => updateItem(item.id, "rate", e.target.value)}
                  />
                  <Input
                    label="Days"
                    type="number"
                    min="1"
                    step="1"
                    placeholder="1"
                    value={item.days}
                    onChange={(e) => updateItem(item.id, "days", e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <p className="text-sm font-medium text-muted-foreground">Unit</p>
                  <div className="grid grid-cols-4 gap-2" role="group" aria-label={`Unit for item ${index + 1}`}>
                    {[
                      { value: "", label: "None" },
                      { value: "sqft", label: "sqft" },
                      { value: "feet", label: "feet" },
                      { value: "meter", label: "meter" },
                    ].map((unit) => (
                      <button
                        key={unit.value}
                        type="button"
                        onClick={() => updateItem(item.id, "unit", unit.value)}
                        className={`min-h-11 rounded-xl border px-2 text-sm font-medium transition-all ${
                          item.unit === unit.value
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-input bg-card text-muted-foreground hover:bg-secondary"
                        }`}
                        aria-pressed={item.unit === unit.value}
                      >
                        {unit.label}
                      </button>
                    ))}
                  </div>
                </div>

                {(item.quantity && item.rate) && (
                  <div className="flex justify-end pt-2 border-t border-border">
                    <span className="text-sm font-semibold text-foreground">
                      ₹ {calculateItemTotal(item).toLocaleString('en-IN')}
                    </span>
                  </div>
                )}
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={addItem}
            className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-primary/30 py-3 text-base font-semibold text-primary transition-colors hover:bg-primary/5"
          >
            <Plus className="w-5 h-5" />
            Add Item
          </button>
        </section>

        {/* Summary Section */}
        <section className="bg-card rounded-2xl p-4 shadow-medium space-y-3">
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Subtotal</span>
            <span className="font-medium">₹ {subtotal.toLocaleString('en-IN')}</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">CGST (9%)</span>
            <span className="font-medium">₹ {cgst.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">SGST (9%)</span>
            <span className="font-medium">₹ {sgst.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</span>
          </div>
          <div className="border-t border-border pt-3 flex justify-between">
            <span className="font-semibold text-foreground">Total</span>
            <span className="text-xl font-bold text-primary">₹ {total.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</span>
          </div>
        </section>
      </div>

      {/* Fixed Bottom Button */}
      <div className="fixed bottom-0 left-0 right-0 p-4 bg-background/80 backdrop-blur-lg border-t border-border">
        <Button 
          className="w-full h-14 text-base font-semibold rounded-2xl shadow-lifted"
          onClick={generateInvoice}
          disabled={isGenerating}
        >
          {isGenerating ? (
            <>
              <Loader2 className="w-5 h-5 mr-2 animate-spin" />
              Generating...
            </>
          ) : (
            <>
              {editingInvoiceId ? <Pencil className="w-5 h-5 mr-2" /> : <FileText className="w-5 h-5 mr-2" />}
              {editingInvoiceId ? "Save & Download Updated Invoice" : "Generate Invoice"}
            </>
          )}
        </Button>
      </div>

      <Sheet open={isHistoryOpen} onOpenChange={setIsHistoryOpen}>
        <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto rounded-t-3xl px-4 pb-8 pt-6">
          <SheetHeader className="text-left">
            <SheetTitle className="text-xl">Recent Invoices</SheetTitle>
            <SheetDescription className="text-base">
              {recentInvoices.length > 0
                ? `Latest ${recentInvoices.length} saved on this device`
                : "Generated invoices will appear here."}
            </SheetDescription>
          </SheetHeader>

          <div className="mt-5 space-y-3">
            {recentInvoices.map((invoice) => (
              <div
                key={invoice.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4 shadow-soft"
              >
                <div className="min-w-0">
                  <p className="truncate text-base font-semibold text-foreground">
                    {invoice.invoiceNumber}
                  </p>
                  <p className="truncate text-sm text-muted-foreground">
                    {invoice.recipientName}
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {invoice.invoiceDate}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  className="h-12 min-w-24 text-base"
                  onClick={() => editInvoice(invoice)}
                  aria-label={`Edit invoice ${invoice.invoiceNumber}`}
                >
                  <Pencil className="h-5 w-5" />
                  Edit
                </Button>
              </div>
            ))}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
};
